//! The first writers beside an output make one complete reservation namespace.

#[cfg(target_os = "linux")]
use std::ffi::OsStr;
use std::fs;
use std::io;
#[cfg(target_os = "linux")]
use std::os::unix::ffi::OsStrExt;
use std::path::Path;
use std::sync::{Arc, Barrier};
use std::thread;

use mokly_platform::error;
use mokly_platform::rename::{Rename, SystemRename};
use mokly_static::error::{Error, Result};
use mokly_static::filesystem::SystemFiles;
use mokly_static::location::Boundary;
use mokly_static::transaction::{OutputTransactions, Transaction, Transactions};
use tempfile::TempDir;

const NAMESPACE: &str = ".mokly-export-reservations";
const OWNER: &[u8] = b"mokly-export-reservations-v1\n";

fn open(
    root: &Path,
    output: impl AsRef<Path>,
    rename: Arc<dyn Rename>,
) -> Result<Box<dyn Transaction>> {
    let boundary = Boundary {
        allowed: root.into(),
        lexical_allowed: None,
        roots: vec![],
        inputs: vec![],
    };
    OutputTransactions {
        files: Arc::new(SystemFiles),
        rename,
    }
    .open(&root.join(output), boundary)
}

fn names(directory: &Path) -> Vec<String> {
    let mut names: Vec<_> = fs::read_dir(directory)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

/// Runs its action between the complete private directory and its move into place.
struct Before<F>(F);
impl<F: Fn(&Path, &Path) -> error::Result<()> + Send + Sync> Rename for Before<F> {
    fn exclusive(&self, source: &Path, destination: &Path) -> error::Result<()> {
        assert_eq!(names(source), [".owner"]);
        assert_eq!(fs::read(source.join(".owner")).unwrap(), OWNER);
        (self.0)(source, destination)?;
        SystemRename.exclusive(source, destination)
    }
}

#[test]
fn first_writers_that_start_together_each_reserve_their_output() {
    for _ in 0..25 {
        let temporary = TempDir::new().unwrap();
        let root = &dunce::canonicalize(temporary.path()).unwrap();
        let barrier = &Barrier::new(8);
        let transactions: Vec<_> = thread::scope(|scope| {
            let writers: Vec<_> = (0..8)
                .map(|writer| {
                    scope.spawn(move || {
                        barrier.wait();
                        open(root, format!("site-{writer}"), Arc::new(SystemRename))
                    })
                })
                .collect();
            writers
                .into_iter()
                .map(|writer| writer.join().unwrap().unwrap())
                .collect()
        });
        assert_eq!(names(root), [NAMESPACE]);
        assert_eq!(names(&root.join(NAMESPACE).join("locks")).len(), 8);
        drop(transactions);
    }
}

#[test]
fn a_writer_that_loses_the_race_uses_the_namespace_of_the_first_writer() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let first = root.clone();
    let race = Before(move |_: &Path, _: &Path| {
        drop(open(&first, "first", Arc::new(SystemRename)).unwrap());
        Ok(())
    });
    let _second = open(&root, "second", Arc::new(race)).unwrap();
    assert_eq!(names(&root), [NAMESPACE]);
    assert_eq!(
        names(&root.join(NAMESPACE).join("locks")),
        ["first", "second"]
    );
}

#[test]
fn a_directory_that_mokly_did_not_make_is_refused_and_stays() {
    for files in [vec![], vec!["authored.txt"]] {
        for late in [false, true] {
            let temporary = TempDir::new().unwrap();
            let root = dunce::canonicalize(temporary.path()).unwrap();
            let expected = files.clone();
            let files = files.clone();
            let author = move |_: &Path, namespace: &Path| {
                fs::create_dir(namespace).unwrap();
                for file in &files {
                    fs::write(namespace.join(file), "keep").unwrap();
                }
                Ok(())
            };
            let rename: Arc<dyn Rename> = if late {
                Arc::new(Before(author))
            } else {
                author(&root, &root.join(NAMESPACE)).unwrap();
                Arc::new(SystemRename)
            };
            let error = open(&root, "site", rename).err().unwrap();
            assert!(
                matches!(&error, Error::Unexpected { path } if path.ends_with(NAMESPACE)),
                "{error}"
            );
            assert_eq!(names(&root), [NAMESPACE]);
            assert_eq!(names(&root.join(NAMESPACE)), expected);
        }
    }
}

#[test]
fn a_namespace_that_cannot_move_into_place_leaves_no_directory() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let refused = Before(|_: &Path, _: &Path| Err(error::Error::io(io::Error::other("refused"))));
    let error = open(&root, "site", Arc::new(refused)).err().unwrap();
    assert!(matches!(error, Error::Internal(_)), "{error}");
    assert_eq!(names(&root), [""; 0]);
}

#[test]
fn a_directory_or_a_file_that_mokly_did_not_make_stays_under_the_private_name() {
    for (replaced, text) in [
        (true, None),
        (true, Some("authored")),
        (false, Some("authored")),
    ] {
        let temporary = TempDir::new().unwrap();
        let root = dunce::canonicalize(temporary.path()).unwrap();
        let author = Before(move |private: &Path, _: &Path| {
            if replaced {
                fs::rename(private, private.with_file_name("moved")).unwrap();
                fs::create_dir(private).unwrap();
            }
            if let Some(text) = text {
                fs::write(private.join(".owner"), text).unwrap();
            }
            Err(error::Error::io(io::Error::other("refused")))
        });
        let error = open(&root, "site", Arc::new(author)).err().unwrap();
        let Error::Recovery { path, .. } = error else {
            panic!("the kept directory must be named: {error}")
        };
        assert!(path.is_dir());
        assert_eq!(
            fs::read_to_string(path.join(".owner")).ok().as_deref(),
            text
        );
    }
}

#[cfg(target_os = "linux")]
#[test]
fn an_output_name_that_is_not_utf8_reserves_that_exact_name() {
    let name = OsStr::from_bytes(b"site-\xff");
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let transaction = open(&root, name, Arc::new(SystemRename)).unwrap();
    assert_eq!(transaction.output(), root.join(name));
    let reservation = root.join(NAMESPACE).join("locks").join(name);
    assert_eq!(transaction.recovery_path(), reservation);
    assert!(reservation.is_dir());
    transaction.abandon().unwrap();
}
