//! A checked destination opens only when nothing changed it since the check.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_platform::rename::SystemRename;
use mokly_static::error::Error;
use mokly_static::filesystem::SystemFiles;
use mokly_static::transaction::{OutputTransactions, Transactions};
use tempfile::TempDir;

use super::boundary;

fn writer() -> Box<dyn Transactions> {
    Box::new(OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    })
}

/// The path of each entry under a directory, without following links.
fn entries(root: &Path) -> Vec<PathBuf> {
    let mut found = Vec::new();
    for entry in fs::read_dir(root).unwrap() {
        let path = entry.unwrap().path();
        if fs::symlink_metadata(&path).unwrap().is_dir() {
            found.extend(entries(&path));
        }
        found.push(path);
    }
    found.sort();
    found
}

#[test]
fn a_root_named_after_the_check_refuses_the_output_before_the_first_write() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    fs::create_dir(root.join("stories")).unwrap();
    let writer = writer();
    let output = root.join("stories/generated/site");
    let before = entries(&root);
    let mut complete = boundary(&root);
    let checked = writer.check(&output, &complete).unwrap();
    assert_eq!(entries(&root), before);
    complete.roots.push(root.join("stories"));
    assert!(matches!(
        writer.open_checked(checked, complete),
        Err(Error::Destination { path }) if path == output
    ));
    assert_eq!(entries(&root), before);
}

#[test]
fn an_output_that_appears_after_the_check_is_refused_before_the_first_write() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let writer = writer();
    let output = root.join("nested/site");
    let checked = writer.check(&output, &boundary(&root)).unwrap();
    fs::create_dir_all(&output).unwrap();
    let before = entries(&root);
    assert!(matches!(
        writer.open_checked(checked, boundary(&root)),
        Err(Error::Replaced { path }) if path == output
    ));
    assert_eq!(entries(&root), before);
}

#[test]
fn another_directory_at_the_checked_path_is_refused_before_the_first_write() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let writer = writer();
    let output = root.join("site");
    fs::create_dir(&output).unwrap();
    let checked = writer.check(&output, &boundary(&root)).unwrap();
    fs::rename(&output, root.join("earlier")).unwrap();
    fs::create_dir(&output).unwrap();
    let before = entries(&root);
    assert!(matches!(
        writer.open_checked(checked, boundary(&root)),
        Err(Error::Replaced { path }) if path == output
    ));
    assert_eq!(entries(&root), before);
}

#[cfg(unix)]
#[test]
fn a_link_retargeted_after_the_check_is_refused_before_the_first_write() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    fs::create_dir(root.join("owned")).unwrap();
    fs::create_dir(root.join("other")).unwrap();
    std::os::unix::fs::symlink(root.join("owned"), root.join("alias")).unwrap();
    let writer = writer();
    let checked = writer
        .check(&root.join("alias/site"), &boundary(&root))
        .unwrap();
    fs::remove_file(root.join("alias")).unwrap();
    std::os::unix::fs::symlink(root.join("other"), root.join("alias")).unwrap();
    let before = entries(&root);
    assert!(matches!(
        writer.open_checked(checked, boundary(&root)),
        Err(Error::Replaced { path }) if path == root.join("owned/site")
    ));
    assert_eq!(entries(&root), before);
}

#[cfg(unix)]
#[test]
fn the_check_refuses_an_output_below_a_dangling_link() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    std::os::unix::fs::symlink(root.join("absent"), root.join("alias")).unwrap();
    assert!(matches!(
        writer().check(&root.join("alias/site"), &boundary(&root)),
        Err(Error::Unexpected { path }) if path == root.join("alias")
    ));
}

#[test]
fn the_check_refuses_a_reserved_output() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let writer = writer();
    let output = root.join("site");
    let transaction = writer.open(&output, boundary(&root)).unwrap();
    assert!(matches!(
        writer.check(&output, &boundary(&root)),
        Err(Error::Reserved { path }) if path == transaction.recovery_path()
    ));
    transaction.abandon().unwrap();
    writer.check(&output, &boundary(&root)).unwrap();
}
