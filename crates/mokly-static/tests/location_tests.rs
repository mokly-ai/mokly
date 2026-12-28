//! Real output confinement includes roots, aliases, runtime names, and input ancestors.

use std::fs;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_platform::rename::SystemRename;
use mokly_static::error::Error;
use mokly_static::filesystem::SystemFiles;
use mokly_static::location::Boundary;
use mokly_static::transaction::{OutputTransactions, Transactions};
use tempfile::TempDir;

fn boundary(root: &Path) -> Boundary {
    Boundary {
        allowed: root.into(),
        lexical_allowed: None,
        roots: vec![root.join("specs")],
        inputs: vec![root.join("config.json"), root.join("package.json")],
    }
}
#[test]
fn refuses_source_roots_repository_ancestors_and_private_names() {
    let temporary = TempDir::new().unwrap();
    let root = Canonical(dunce::canonicalize(temporary.path()).unwrap());
    fs::create_dir(root.path().join("specs")).unwrap();
    let writer: &dyn Transactions = &OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    };
    for path in [
        ".",
        "specs",
        "specs/site",
        "node_modules/site",
        ".git/site",
        ".mokly-export-reservations/site",
        "../escape",
    ] {
        assert!(
            writer
                .open(&root.path().join(path), boundary(root.path()))
                .is_err(),
            "{path}"
        );
    }
    let transaction = writer
        .open(&root.path().join("nested/output"), boundary(root.path()))
        .unwrap();
    transaction.abandon().unwrap();
}

#[cfg(unix)]
#[test]
fn confined_aliases_pin_the_real_destination_and_retargeting_is_detected() {
    let temporary = TempDir::new().unwrap();
    let root = Canonical(dunce::canonicalize(temporary.path()).unwrap());
    fs::create_dir(root.path().join("specs")).unwrap();
    fs::create_dir(root.path().join("owned")).unwrap();
    fs::create_dir(root.path().join("other")).unwrap();
    std::os::unix::fs::symlink(root.path().join("owned"), root.path().join("alias")).unwrap();
    let writer: &dyn Transactions = &OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    };
    let mut transaction = writer
        .open(&root.path().join("alias/site"), boundary(root.path()))
        .unwrap();
    assert_eq!(transaction.output(), root.path().join("owned/site"));
    fs::remove_file(root.path().join("alias")).unwrap();
    std::os::unix::fs::symlink(root.path().join("other"), root.path().join("alias")).unwrap();
    assert!(transaction.protect(vec![]).is_err());
    transaction.abandon().unwrap();
    assert!(!root.path().join("other/site").exists());
}

#[cfg(unix)]
#[test]
fn rejects_output_symlinks_and_escape_aliases_including_dangling_links() {
    let temporary = TempDir::new().unwrap();
    let root = Canonical(dunce::canonicalize(temporary.path()).unwrap());
    let outside = TempDir::new().unwrap();
    let writer: &dyn Transactions = &OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    };
    std::os::unix::fs::symlink(outside.path(), root.path().join("escape")).unwrap();
    std::os::unix::fs::symlink(root.path().join("missing"), root.path().join("dangling")).unwrap();
    for path in ["escape/site", "escape", "dangling"] {
        assert!(
            writer
                .open(&root.path().join(path), boundary(root.path()))
                .is_err()
        );
    }
}

struct Canonical(std::path::PathBuf);
impl Canonical {
    fn path(&self) -> &std::path::Path {
        &self.0
    }
}

#[cfg(unix)]
#[test]
fn an_absolute_output_through_a_repository_alias_checks_like_with_like() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let alias_parent = TempDir::new().unwrap();
    let alias = alias_parent.path().join("repository");
    std::os::unix::fs::symlink(&root, &alias).unwrap();
    let writer: &dyn Transactions = &OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    };
    let transaction = writer.open(&alias.join("site"), boundary(&root)).unwrap();
    assert_eq!(transaction.output(), root.join("site"));
    transaction.abandon().unwrap();
}

#[test]
fn a_raw_temporary_root_uses_the_canonical_repository_boundary() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let writer: &dyn Transactions = &OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    };
    let transaction = writer
        .open(&temporary.path().join("site"), boundary(&root))
        .unwrap();
    assert_eq!(transaction.output(), root.join("site"));
    transaction.abandon().unwrap();
}

#[cfg(unix)]
#[test]
fn repository_aliases_keep_outer_protections_and_detect_retargeting() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let alias_parent = TempDir::new().unwrap();
    let alias = alias_parent.path().join("repository");
    let outside = TempDir::new().unwrap();
    fs::create_dir_all(root.join("node_modules/x")).unwrap();
    fs::create_dir_all(root.join("specs")).unwrap();
    fs::create_dir_all(root.join(".git")).unwrap();
    std::os::unix::fs::symlink(&root, &alias).unwrap();
    std::os::unix::fs::symlink(&root, root.join("node_modules/x/self")).unwrap();
    let writer: &dyn Transactions = &OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    };
    for suffix in [
        "",
        ".git/site",
        "node_modules/site",
        "specs/site",
        "node_modules/x/self/site",
    ] {
        assert!(
            writer.open(&alias.join(suffix), boundary(&root)).is_err(),
            "{suffix}"
        );
    }
    let mut transaction = writer.open(&alias.join("site"), boundary(&root)).unwrap();
    fs::remove_file(&alias).unwrap();
    std::os::unix::fs::symlink(outside.path(), &alias).unwrap();
    assert!(transaction.protect(vec![]).is_err());
    transaction.abandon().unwrap();
    assert!(!outside.path().join("site").exists());
}

#[test]
fn a_package_root_spelled_through_a_file_keeps_the_output_open() {
    let temporary = TempDir::new().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    fs::create_dir_all(root.join("specs")).unwrap();
    fs::create_dir_all(root.join("ui")).unwrap();
    fs::write(root.join("ui/package.json"), "{}").unwrap();
    fs::write(root.join("file.txt"), "text").unwrap();
    fs::write(
        root.join("mokly.config.json"),
        r#"{"moduleResolution":{"packageRoots":["file.txt/../ui"]}}"#,
    )
    .unwrap();
    let loader: &dyn ConfigLoader = &Loader {
        tree: Arc::new(WorkingTree),
    };
    let config = loader.load(&root, Some("mokly.config.json")).unwrap();
    let writer: &dyn Transactions = &OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    };
    let transaction = writer
        .open(
            &root.join("mokly-static"),
            Boundary::catalogue(&config, root.clone()),
        )
        .unwrap();
    transaction.abandon().unwrap();
}

fn writer() -> Box<dyn Transactions> {
    Box::new(OutputTransactions {
        files: Arc::new(SystemFiles),
        rename: Arc::new(SystemRename),
    })
}

/// The path of each entry under a directory, without following links.
fn entries(root: &Path) -> Vec<std::path::PathBuf> {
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
