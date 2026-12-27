//! What stands at the end of a blocked way decides whether the way leads on.
#![cfg(unix)]

use std::fs;
use std::os::unix::fs::symlink;
use std::sync::Arc;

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
    symlink("moved", root.join("way")).unwrap();
    assert_eq!(ways.map(leads_on), [true; 4]);
}
