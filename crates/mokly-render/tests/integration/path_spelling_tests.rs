//! The record of the entries that esbuild can take for a part of an import path.

use std::fs;
use std::os::unix::fs::{PermissionsExt, symlink};

use mokly_render::physical_inputs::{PhysicalInputs, SystemPhysicalInputs};
use mokly_sidecar::compiled::{PhysicalEntry, PhysicalEntryKind, PhysicalInput};

#[test]
fn a_spellings_record_rejects_only_names_that_esbuild_can_confuse() {
    let directory = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(directory.path()).unwrap();
    let folder = |name: &str| PhysicalEntry {
        name: name.into(),
        kind: PhysicalEntryKind::Directory,
        target: None,
    };
    for name in ["kit", "né", "\u{1c89}"] {
        fs::create_dir(root.join(name)).unwrap();
    }
    let record = PhysicalInput::Spellings {
        entries: vec![folder("kit"), folder("né"), folder("\u{1c89}")],
    };
    let matches = || SystemPhysicalInputs.matches(&root, &record).unwrap();
    for name in ["kits", "ñit", "n", "néé", "nè", "\u{1c8a}"] {
        fs::create_dir(root.join(name)).unwrap();
        assert!(matches(), "{name}");
    }
    for name in ["KIT", "\u{212a}it", "k\u{130}t", "NÉ"] {
        fs::create_dir(root.join(name)).unwrap();
        assert!(!matches(), "{name}");
        fs::remove_dir(root.join(name)).unwrap();
    }
    fs::remove_dir(root.join("né")).unwrap();
    assert!(!matches());
    fs::write(root.join("né"), "").unwrap();
    assert!(!matches());
}

#[test]
fn a_spellings_record_keeps_a_link_that_reaches_nothing_and_a_folder_without_a_listing() {
    let directory = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(directory.path()).unwrap();
    symlink(root.join("later"), root.join("open")).unwrap();
    let record = PhysicalInput::Spellings {
        entries: vec![PhysicalEntry {
            name: "open".into(),
            kind: PhysicalEntryKind::Link,
            target: None,
        }],
    };
    let matches = || SystemPhysicalInputs.matches(&root, &record).unwrap();
    assert!(matches(), "a link that reaches nothing");
    fs::create_dir(root.join("later")).unwrap();
    assert!(!matches());

    let unlisted = PhysicalInput::Spellings {
        entries: Vec::new(),
    };
    let kit = root.join("kit");
    fs::create_dir(&kit).unwrap();
    let matches = || SystemPhysicalInputs.matches(&kit, &unlisted).unwrap();
    assert!(!matches(), "a folder that can be listed");
    fs::set_permissions(&kit, fs::Permissions::from_mode(0o111)).unwrap();
    // The superuser can list each folder.
    assert_eq!(matches(), fs::read_dir(&kit).is_err());
}

#[test]
fn a_directory_record_keeps_a_link_that_reaches_nothing_until_it_reaches_a_file() {
    let directory = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(directory.path()).unwrap();
    let listed = root.join("listed");
    let target = root.join("later.json");
    fs::create_dir(&listed).unwrap();
    symlink(&target, listed.join("package.json")).unwrap();
    let record = PhysicalInput::Directory {
        entries: vec![PhysicalEntry {
            name: "package.json".into(),
            kind: PhysicalEntryKind::Link,
            target: None,
        }],
    };
    let names = ["package.json".to_owned()];
    let matches = || {
        let reader = SystemPhysicalInputs;
        (
            reader.matches(&listed, &record).unwrap(),
            reader.matches_candidates(&listed, &record, &names).unwrap(),
        )
    };
    assert_eq!(matches(), (true, true));
    fs::write(&target, "{}").unwrap();
    assert_eq!(matches(), (false, false));
}
