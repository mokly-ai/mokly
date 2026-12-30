//! The end of a blocked way decides whether the way leads on, and Unix keeps the time of a change.
#![cfg(unix)]

use std::fs;
use std::os::unix::fs::symlink;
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
