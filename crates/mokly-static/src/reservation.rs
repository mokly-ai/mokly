//! Exclusive writer admission and non-recursive reservation cleanup.

use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::error::{Error, Result};
use crate::filesystem::{Entry, Files};
use crate::location;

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
    name: &'a str,
    namespace: PathBuf,
    locks: PathBuf,
    reservation: PathBuf,
}

impl<'a> Paths<'a> {
    fn new(output: &'a Path) -> Result<Self> {
        let (Some(parent), Some(name)) = (
            output.parent(),
            output.file_name().and_then(|name| name.to_str()),
        ) else {
            return Err(Error::Destination {
                path: output.into(),
            });
        };
        let namespace = parent.join(".mokly-export-reservations");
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
/// case and alias rules decide which outputs share a lock.
pub(crate) fn acquire(files: &dyn Files, output: &Path) -> Result<PathBuf> {
    let Paths {
        parent,
        name,
        namespace,
        locks,
        reservation,
    } = Paths::new(output)?;
    location::directories(files, parent)?;
    if files.entry(&namespace)?.is_none() {
        match files.mkdir(&namespace) {
            Ok(()) => files.write(&namespace.join(".owner"), OWNER)?,
            Err(_) => check_namespace(files, &namespace)?,
        }
    }
    check_namespace(files, &namespace)?;
    location::directories(files, &locks)?;
    if files.mkdir(&reservation).is_err() {
        return Err(Error::Reserved { path: reservation });
    }
    let bytes = serde_json::to_vec(&Marker {
        schema_version: 2,
        output: name,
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
