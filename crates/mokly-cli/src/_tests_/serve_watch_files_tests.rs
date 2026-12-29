//! The end of a blocked way decides whether the way leads on, and Unix keeps the time of a change.
#![cfg(unix)]

use std::fs;
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use mokly_catalogue::working_tree::WorkingTree;

use super::{NativeObservers, Observers};

#[test]
fn a_way_leads_on_through_a_directory_a_link_or_a_folder_that_became_a_link() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let files = NativeObservers(Arc::new(WorkingTree));
    let leads_on = |entry: &str| files.leads_on(&root.join(entry));
    fs::create_dir_all(root.join("way/folder")).unwrap();
    fs::write(root.join("way/notes"), "").unwrap();
    symlink("gone", root.join("way/link")).unwrap();
    let ways = ["way/folder", "way/link", "way/notes", "way/gone"];
    assert_eq!(ways.map(leads_on), [true, true, false, false]);
    fs::rename(root.join("way"), root.join("moved")).unwrap();
    symlink("absent/target", root.join("way")).unwrap();
    assert_eq!(ways.map(leads_on), [true; 4], "the link leads nowhere yet");
    fs::remove_file(root.join("way")).unwrap();
    symlink("moved", root.join("way")).unwrap();
    assert_eq!(ways.map(leads_on), [true; 4]);
    assert!(
        leads_on("way/gone/notes"),
        "the new place has no such folder"
    );
}

#[test]
fn a_program_cannot_hide_the_time_of_a_change() {
    let temporary = tempfile::tempdir().unwrap();
    let files = NativeObservers(Arc::new(WorkingTree));
    let file = temporary.path().join("file");
    let hour = Duration::from_secs(3600);
    let before = files.now() - Duration::from_secs(1);
    for own in [before - hour, before + hour] {
        fs::write(&file, "").unwrap();
        let opened = fs::File::options().write(true).open(&file).unwrap();
        opened.set_modified(own).unwrap();
        for time in [files.touched(&file), files.saved(&file)] {
            let time = time.unwrap();
            assert!(before < time && time <= files.now(), "{time:?}");
        }
    }
    let link = temporary.path().join("link");
    symlink(&file, &link).unwrap();
    assert_eq!(files.saved(&link), None);
}

/// The two times tell a move apart from a new mode and from another entry beside the folder.
#[test]
fn only_a_move_changes_the_folder_and_the_names_beside_it() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let files = NativeObservers(Arc::new(WorkingTree));
    let place = root.join("rules/set");
    let old = files.now() - Duration::from_secs(3600);
    let age = |path: &Path| fs::File::open(path).unwrap().set_modified(old).unwrap();
    let prepare = |name: &str| {
        fs::create_dir_all(root.join(name).join("deep")).unwrap();
        age(&root.join(name));
    };
    let mode = |_: &Path| fs::set_permissions(&place, fs::Permissions::from_mode(0o750)).unwrap();
    let beside = |_: &Path| fs::write(root.join("rules/other"), "").unwrap();
    let moved = |prepared: &Path| {
        fs::rename(&place, root.join("old")).unwrap();
        fs::rename(prepared, &place).unwrap();
    };
    prepare("rules/set");
    for (name, change, expected) in [
        ("a new mode", &mode as &dyn Fn(&Path), [true, false]),
        ("another entry", &beside, [false, true]),
        ("a move", &moved, [true, true]),
    ] {
        prepare("prepared");
        age(&root.join("rules"));
        let start = files
            .placed(&place)
            .max(files.placed(&root.join("prepared")));
        while files.now() < start.unwrap() + Duration::from_millis(20) {
            std::hint::spin_loop();
        }
        let start = files.now() - Duration::from_millis(10);
        change(&root.join("prepared"));
        let times = [files.placed(&place), files.renamed(&place)];
        assert_eq!(times.map(|time| time.unwrap() > start), expected, "{name}");
    }
}
