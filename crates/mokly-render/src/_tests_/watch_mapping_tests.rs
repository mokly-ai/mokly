//! The files of a failed sidecar request compare with the states that the sidecar saw, and a
//! folder input watches no file that its path reaches.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Arc;

use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::methods::ModuleResolution;
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::{Name, Reads, inputs};
use crate::side::SideInputs;

fn side() -> SideInputs {
    SideInputs {
        source_root: "/repo".into(),
        repository_roots: vec!["/repo".into()],
        module_resolution: ModuleResolution::default(),
        configuration_directory: String::new(),
        context: "head".into(),
        dependency_aliases: BTreeMap::new(),
        vite_inputs: None,
        dependency_roots: Vec::new(),
    }
}

#[test]
fn a_file_that_changed_after_the_failed_request_saw_it_counts_as_changed() {
    let states = ReadStates::new(Arc::new(Unimock::new(
        FileStatesMock::state
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok((!path.ends_with("gone.ts")).then(|| FileState::new("1:1", 2, 3)))
            }),
    )));
    let sources = Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, _| Ok(None)),
    );
    let side = side();
    let failed = FailedLookups::from([
        ("lib/same.ts".into(), Some("1:1:2:3".into())),
        ("lib/edited.ts".into(), Some("1:1:1:1".into())),
        ("lib/gone.ts".into(), None),
        ("lib/created.ts".into(), None),
    ]);
    let reads = Reads {
        states: &states,
        consumed: None,
        failed: Some(&failed),
        moved: Vec::new(),
        replaced: BTreeSet::new(),
    };
    let watched = inputs(
        failed.keys(),
        Path::new("/repo"),
        &side,
        &sources,
        Some(&reads),
    )
    .unwrap();
    assert!(failed.keys().eq(&watched.files));
    for (file, changed) in [
        ("lib/same.ts", false),
        ("lib/edited.ts", true),
        ("lib/gone.ts", false),
        ("lib/created.ts", true),
    ] {
        assert_eq!(
            states.changed(&Path::new("/repo").join(file)),
            changed,
            "{file}"
        );
    }
}

/// A good bundle gives the places where a failed renderer looked for a module.
#[test]
fn a_file_that_appeared_after_a_good_request_missed_it_counts_as_changed() {
    let states = ReadStates::new(Arc::new(Unimock::new(
        FileStatesMock::state
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(path
                    .ends_with("created.ts")
                    .then(|| FileState::new("1:1", 2, 3)))
            }),
    )));
    let sources = Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, _| Ok(None)),
    );
    let consumed = FailedLookups::from([
        ("lib/gone.ts".into(), None),
        ("lib/created.ts".into(), None),
    ]);
    let reads = Reads {
        states: &states,
        consumed: Some(&consumed),
        failed: None,
        moved: Vec::new(),
        replaced: BTreeSet::new(),
    };
    let root = Path::new("/repo");
    inputs(consumed.keys(), root, &side(), &sources, Some(&reads)).unwrap();
    assert!(!states.changed(&root.join("lib/gone.ts")));
    assert!(states.changed(&root.join("lib/created.ts")));
}

#[test]
fn a_folder_input_that_reaches_a_file_watches_only_its_own_link() {
    use FileKind::{Directory, File, Symlink};
    let sources = Unimock::new(SourceTreeMock::project.each_call(matching!(_)).answers(
        &|_, path| {
            let path = path.strip_prefix("/repo").unwrap().to_str().unwrap();
            let node = |identity: &str, kind, lexical_kind| {
                Ok(Some(Node {
                    identity: Path::new("/repo").join(identity),
                    kind,
                    lexical_kind,
                }))
            };
            match path {
                "to-file" | "alias/to-file" | "real/to-file" => node("notes", File, Symlink),
                "alias" => node("real", Directory, Symlink),
                "notes" => node("notes", File, File),
                "to-folder" => node("book", Directory, Symlink),
                "book" => node("book", Directory, Directory),
                "" => node("", Directory, Directory),
                _ => Ok(None),
            }
        },
    ));
    let watched = |names: [Name<'_>; 5]| {
        let inputs = inputs(names, Path::new("/repo"), &side(), &sources, None).unwrap();
        inputs.files
    };
    let names = ["to-file", "alias/to-file", "notes", "to-folder", "gone"].map(String::from);
    let set = |names: &[&str]| names.iter().map(|name| (*name).into()).collect();
    let folders = watched(names.each_ref().map(Name::folder));
    let expected: BTreeSet<String> = set(&["to-file", "real/to-file", "to-folder", "book", "gone"]);
    assert_eq!(folders, expected);
    let files = watched(names.each_ref().map(Name::from));
    let expected: BTreeSet<String> = set(&[
        "to-file",
        "alias/to-file",
        "notes",
        "to-folder",
        "book",
        "gone",
    ]);
    assert_eq!(files, expected);
}
