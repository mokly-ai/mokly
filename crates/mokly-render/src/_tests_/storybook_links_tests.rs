//! Each link of a Storybook folder keeps its last written target.

use std::collections::{BTreeMap, BTreeSet};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_source_interface::error::SourceError;
use mokly_source_interface::read_states::FollowedLinks;
use unimock::{MockFn, Unimock, matching};

use crate::physical_inputs::{PhysicalInputs, PhysicalInputsMock, SystemPhysicalInputs};
use crate::storybook_links::FolderLinks;

/// Lists for a disk where `kept` points to `store`, `missing` is absent, and no read of `denied`
/// succeeds.
fn links() -> FolderLinks {
    let reader = PhysicalInputsMock::matches_link.stub(|each| {
        each.call(matching!((path, _) if path.ends_with("denied")))
            .answers(&|_, path, _| {
                Err(SourceError::Io {
                    operation: "read",
                    path: path.into(),
                    source: ErrorKind::PermissionDenied.into(),
                })
            });
        each.call(matching!(_, _)).answers(&|_, path, written| {
            let target = path.ends_with("kept").then(|| Path::new("store"));
            Ok(written == target)
        });
    });
    let entry = PhysicalInputsMock::matches
        .each_call(matching!(_, _))
        .answers(&|_, path, _| Ok(path.ends_with("missing")));
    FolderLinks::new(Arc::new(Unimock::new((reader, entry)).no_verify_in_drop()))
}

/// Whether the list of `book` is current, and which of its paths moved, after a probe of `book`
/// that passed `passed`.
fn probed(links: &FolderLinks, passed: &[(&str, Option<&str>)]) -> (bool, Vec<PathBuf>) {
    let passed = passed
        .iter()
        .map(|(link, target)| ((*link).into(), target.map(Into::into)))
        .collect();
    links.record(
        Path::new("/repo"),
        [&"book".to_owned()],
        &BTreeMap::from([("book".into(), passed)]),
    );
    let book = [PathBuf::from("/repo/book")];
    let paths = links.paths(&book).into_iter();
    let moved = paths.filter(|path| links.moved(path)).collect();
    (links.current(&book), moved)
}

#[test]
fn a_new_target_moves_a_link_and_a_failed_read_only_ends_reuse() {
    let links = links();
    for (link, target, current, moved) in [
        ("kept", Some("store"), true, false),
        ("kept", Some("other"), false, true),
        ("missing", None, true, false),
        ("missing", Some("store"), false, true),
        ("denied", Some("store"), false, false),
    ] {
        let path = PathBuf::from("/repo").join(link);
        let moved = moved.then_some(path).into_iter().collect();
        let case = format!("{link} -> {target:?}");
        assert_eq!(
            probed(&links, &[(link, target)]),
            (current, moved),
            "{case}"
        );
    }
    assert_eq!(probed(&links, &[]), (true, Vec::new()));
}

#[test]
fn a_new_list_replaces_the_links_that_the_folder_passed_before() {
    let links = links();
    probed(&links, &[("kept", Some("other"))]);
    probed(&links, &[("missing", None)]);
    let book = [PathBuf::from("/repo/book")];
    assert_eq!(links.paths(&book), BTreeSet::from(["/repo/missing".into()]));
    assert!(!links.moved(Path::new("/repo/kept")));
}

#[test]
fn a_file_on_the_way_blocks_it_and_is_no_link() {
    let temporary = tempfile::tempdir().unwrap();
    let root = &dunce::canonicalize(temporary.path()).unwrap();
    let notes = root.join("notes");
    std::fs::write(&notes, "").unwrap();
    let system: Arc<dyn PhysicalInputs> = Arc::new(SystemPhysicalInputs);
    let links = FolderLinks::new(system);
    let way = BTreeMap::from([("notes".into(), None)]);
    links.record(
        root,
        [&"book".to_owned()],
        &BTreeMap::from([("book".into(), way)]),
    );
    let book = [root.join("book")];
    let seen = || (links.current(&book), links.paths(&book), links.blocked());
    let only = BTreeSet::from([notes.clone()]);
    assert_eq!(seen(), (true, BTreeSet::new(), only.clone()));
    std::fs::remove_file(&notes).unwrap();
    assert_eq!(links.blocked(), only);
    assert_eq!(seen(), (true, only.clone(), only));
    std::fs::create_dir(&notes).unwrap();
    assert!(!links.current(&book) && links.moved(&notes));
}
