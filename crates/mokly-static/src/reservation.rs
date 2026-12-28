//! Exclusive writer admission and non-recursive reservation cleanup.

use std::ffi::OsStr;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::process;
use std::sync::atomic::{AtomicU64, Ordering};

use mokly_model::fixed;
use mokly_platform::rename::Rename;
use serde::Serialize;

use crate::error::{Error, InternalError, IoResult, Result};
use crate::filesystem::{Entry, Files};
use crate::location;

const NAMESPACE: &str = ".mokly-export-reservations";
const OWNER: &[u8] = b"mokly-export-reservations-v1\n";
const TRANSACTION: &str = ".mokly-export-transaction";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Marker<'a> {
    schema_version: u32,
    output: &'a str,
}

struct Paths<'a> {
    parent: &'a Path,
    name: &'a OsStr,
    namespace: PathBuf,
    locks: PathBuf,
    reservation: PathBuf,
}

impl<'a> Paths<'a> {
    fn new(output: &'a Path) -> Result<Self> {
        let (Some(parent), Some(name)) = (output.parent(), output.file_name()) else {
            return Err(Error::Destination {
                path: output.into(),
            });
        };
        let namespace = parent.join(NAMESPACE);
        let locks = namespace.join("locks");
        let reservation = locks.join(name);
        Ok(Self {
            parent,
            name,
            namespace,
            locks,
            reservation,
        })
    }
}

/// Refuses an output that another writer holds, without a write. Only `acquire`
/// admits a writer, because another one can start after this check.
pub(crate) fn check(files: &dyn Files, output: &Path) -> Result<()> {
    let paths = Paths::new(output)?;
    if files.entry(&paths.namespace)?.is_none() {
        location::missing(files, paths.parent)?;
        return Ok(());
    }
    check_namespace(files, &paths.namespace)?;
    match files.entry(&paths.locks)? {
        None => Ok(()),
        Some(Entry::Directory(_)) => match files.entry(&paths.reservation)? {
            None => Ok(()),
            Some(_) => Err(Error::Reserved {
                path: paths.reservation,
            }),
        },
        Some(_) => Err(Error::Unexpected { path: paths.locks }),
    }
}

/// Admits one writer with an atomic `mkdir` of `locks/` plus the output
/// basename in the namespace beside the output. The caller passes the native
/// real path and the basename stays unmodified, so the output filesystem's own
/// case and alias rules decide which outputs share a lock. `root` is the real
/// allowed directory of the output, which must exist.
pub(crate) fn acquire(
    files: &dyn Files,
    rename: &dyn Rename,
    root: &Path,
    output: &Path,
) -> Result<PathBuf> {
    let Paths {
        parent,
        name,
        namespace,
        locks,
        reservation,
    } = Paths::new(output)?;
    location::directories(files, root, parent)?;
    if files.entry(&namespace)?.is_none() {
        create_namespace(files, rename, &namespace)?;
    }
    check_namespace(files, &namespace)?;
    location::directories(files, &namespace, &locks)?;
    if files.mkdir(&reservation).is_err() {
        return Err(Error::Reserved { path: reservation });
    }
    let bytes = serde_json::to_vec(&Marker {
        schema_version: 2,
        output: &name.to_string_lossy(),
    })
    .expect("The reservation marker contains one integer and one string");
    if let Err(primary) = files.write(&reservation.join(TRANSACTION), &bytes) {
        return match cleanup(files, &reservation) {
            Ok(()) => Err(primary),
            Err(cleanup) => Err(Error::Recovery {
                primary: Box::new(primary),
                cleanup: Box::new(cleanup),
                path: reservation,
            }),
        };
    }
    Ok(reservation)
}

/// Makes the namespace complete under a private name beside it and moves it into
/// place, so no other writer sees it without its owner file. When another writer
/// was first, its namespace stays. The caller checks the one that is there.
fn create_namespace(files: &dyn Files, rename: &dyn Rename, namespace: &Path) -> Result<()> {
    let private = private_directory(files, namespace)?;
    let made = files.entry(&private)?;
    let owner = private.join(".owner");
    let mut owned = false;
    let written = files.create_file(&owner).and_then(|mut file| {
        owned = true;
        file.write_all(OWNER).at(fixed!("write"), &owner)
    });
    let created = match written {
        Ok(()) => match rename.exclusive(&private, namespace) {
            Ok(()) => return Ok(()),
            Err(source) => Err(InternalError::Rename { source }.into()),
        },
        failed => failed,
    };
    let removed = remove_private(files, &private, made.as_ref(), owned);
    if files.entry(namespace)?.is_some() {
        if let Err(error) = removed {
            tracing::debug!(%error, "kept a private reservation directory");
        }
        return Ok(());
    }
    match (created, removed) {
        (Err(primary), Err(cleanup)) => Err(Error::Recovery {
            primary: Box::new(primary),
            cleanup: Box::new(cleanup),
            path: private,
        }),
        (created, _) => created,
    }
}

/// Makes one new directory beside the namespace. A process of another container
/// can have the same id, so a name that exists already is never used.
fn private_directory(files: &dyn Files, namespace: &Path) -> Result<PathBuf> {
    static SEQUENCE: AtomicU64 = AtomicU64::new(0);
    loop {
        let private = namespace.with_file_name(format!(
            "{NAMESPACE}-{}-{}",
            process::id(),
            SEQUENCE.fetch_add(1, Ordering::Relaxed)
        ));
        match files.mkdir(&private) {
            Ok(()) => return Ok(private),
            Err(Error::Internal(InternalError::Io { source, .. }))
                if source.kind() == ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
    }
}

/// Removes the private directory that this writer made, with the owner file when the
/// writer made that too. A directory that took its place stays, and so does each file
/// in it that is not the whole owner file or the start of one.
fn remove_private(
    files: &dyn Files,
    private: &Path,
    made: Option<&Entry>,
    owned: bool,
) -> Result<()> {
    if files.entry(private)?.as_ref() != made {
        return Err(Error::Unexpected {
            path: private.into(),
        });
    }
    let owner = private.join(".owner");
    if owned
        && files.entry(&owner)?.is_some()
        && OWNER.starts_with(&files.read(&owner, OWNER.len())?)
    {
        files.unlink(&owner)?;
    }
    files.rmdir(private)
}

fn check_namespace(files: &dyn Files, namespace: &Path) -> Result<()> {
    if !matches!(files.entry(namespace)?, Some(Entry::Directory(_)))
        || !matches!(
            files.entry(&namespace.join(".owner"))?,
            Some(Entry::File(_))
        )
        || files.read(&namespace.join(".owner"), OWNER.len())? != OWNER
    {
        return Err(Error::Unexpected {
            path: namespace.into(),
        });
    }
    Ok(())
}

/// Removes a finished reservation. A non-following stat refuses any backup
/// entry, also a dangling symlink. Only the private stage is removed
/// recursively. The marker is unlinked and the reservation removed with
/// `rmdir`, so a later unowned entry is never swept away. An absent
/// reservation is a no-op.
pub(crate) fn cleanup(files: &dyn Files, root: &Path) -> Result<()> {
    if files.entry(root)?.is_none() {
        return Ok(());
    }
    if files.entry(&root.join("backup"))?.is_some() {
        return Err(Error::Unexpected {
            path: root.join("backup"),
        });
    }
    files.remove_stage(&root.join("stage"))?;
    let marker = root.join(TRANSACTION);
    if files.entry(&marker)?.is_some() {
        files.unlink(&marker)?;
    }
    files.rmdir(root)
}
