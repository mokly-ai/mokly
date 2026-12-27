//! The first state of a path decides, and a compiler read counts where its file was.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use super::{FileState, FileStatesMock, FollowedLinksMock, ReadStates};
use crate::error::SourceError;

type Disk = Arc<Mutex<BTreeMap<PathBuf, FileState>>>;

/// The record of a preparation over a disk that a test can change. A state of `denied` fails.
fn record() -> (ReadStates, Disk) {
    let disk = Disk::default();
    let files = disk.clone();
    let states = Unimock::new(FileStatesMock::state.stub(|each| {
        each.call(matching!((path) if *path == Path::new("denied")))
            .answers(&|_, path| {
                Err(SourceError::Io {
                    operation: "read state",
                    path: path.into(),
                    source: std::io::ErrorKind::PermissionDenied.into(),
                })
            });
        each.call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                Ok(files.lock().unwrap().get(path).cloned())
            }));
    }))
    .no_verify_in_drop();
    (ReadStates::new(Arc::new(states)), disk)
}

fn state(file: &str) -> FileState {
    FileState::new(file, 4, 100)
}

fn put(disk: &Disk, path: &str, state: FileState) {
    disk.lock().unwrap().insert(path.into(), state);
}

fn places(paths: &[&str]) -> BTreeSet<PathBuf> {
    paths.iter().map(PathBuf::from).collect()
}

#[test]
fn a_state_has_the_text_that_the_sidecar_writes() {
    let native = FileState::new("66306:7", 12, 1_700_000_000_123_456_700);
    assert_eq!(
        native,
        FileState::from("66306:7:12:1700000000123456700".to_owned())
    );
}

#[test]
fn a_file_is_settled_until_something_writes_it_after_the_start() {
    let (reads, disk) = record();
    put(&disk, "before", state("1:1"));
    put(
        &disk,
        "after",
        FileState::new("1:2", 4, i128::from(i64::MAX)),
    );
    let settled = ["before", "after", "gone", "denied"].map(|path| reads.settled(Path::new(path)));
    assert_eq!(settled, [true, false, false, false]);
}

#[test]
fn only_a_read_path_with_another_state_changed() {
    let (reads, disk) = record();
    put(&disk, "same", state("1:1"));
    put(&disk, "replaced", state("1:2"));
    put(&disk, "removed", state("1:3"));
    for path in ["same", "replaced", "removed", "created", "denied"] {
        reads.observe(Path::new(path));
    }
    put(&disk, "replaced", state("1:9"));
    put(&disk, "created", state("1:4"));
    put(&disk, "unread", state("1:5"));
    disk.lock().unwrap().remove(Path::new("removed"));
    let paths = ["same", "replaced", "removed", "created", "denied", "unread"];
    let changed = paths.map(|path| reads.changed(Path::new(path)));
    assert_eq!(changed, [false, true, true, true, false, false]);
}

#[test]
fn the_first_state_of_a_path_stays() {
    let (reads, disk) = record();
    let path = Path::new("file");
    put(&disk, "file", state("1:1"));
    reads.observe(path);
    put(&disk, "file", state("1:2"));
    reads.observe(path);
    assert!(reads.changed(path));
    reads.absent(Path::new("later"));
    put(&disk, "later", state("1:3"));
    reads.observe(Path::new("later"));
    assert!(reads.changed(Path::new("later")));
}

#[test]
fn a_path_that_two_reads_saw_in_different_states_changed_for_every_state() {
    let (reads, disk) = record();
    let path = Path::new("file");
    put(&disk, "file", state("1:1"));
    reads.observe(path);
    put(&disk, "file", state("1:2"));
    reads.consumed(&places(&["file"]), &state("1:2"));
    assert!(reads.changed(path));
    put(&disk, "file", state("1:1"));
    assert!(reads.changed(path));
}

#[test]
fn a_compiler_read_counts_for_the_place_that_holds_its_file() {
    let (reads, disk) = record();
    put(&disk, "installed", state("1:1"));
    put(&disk, "other", state("1:2"));
    reads.consumed(&places(&["installed", "other"]), &state("1:1"));
    assert!(!reads.changed(Path::new("installed")));
    assert!(!reads.changed(Path::new("other")));
    put(&disk, "installed", state("1:3"));
    assert!(reads.changed(Path::new("installed")));
}

#[test]
fn a_compiler_read_of_a_file_that_left_its_place_changes_every_place() {
    let (reads, disk) = record();
    put(&disk, "installed", state("1:2"));
    reads.consumed(&places(&["installed", "absent"]), &state("1:1"));
    assert!(reads.changed(Path::new("installed")));
    assert!(reads.changed(Path::new("absent")));
}

#[test]
fn a_path_whose_bytes_a_compiler_did_not_read_changed() {
    let (reads, disk) = record();
    let path = Path::new("file");
    put(&disk, "file", state("1:1"));
    reads.observe(path);
    reads.replaced(path);
    reads.observe(path);
    assert!(reads.changed(path));
}

#[test]
fn a_followed_link_with_another_target_changed() {
    let (reads, _) = record();
    let moved = FollowedLinksMock::moved
        .each_call(matching!(_))
        .answers(&|_, path| path == Path::new("moved"));
    reads.follow(Arc::new(Unimock::new(moved)));
    assert!(reads.changed(Path::new("moved")));
    assert!(!reads.changed(Path::new("kept")));
}

#[test]
fn an_expected_output_counts_until_its_state_changes() {
    let (reads, disk) = record();
    put(&disk, "kept", state("1:1"));
    put(&disk, "edited", state("1:2"));
    put(&disk, "unknown", state("1:3"));
    for path in ["kept", "edited", "removed", "denied"] {
        reads.expect(Path::new(path), || true);
    }
    put(&disk, "edited", state("1:9"));
    put(&disk, "raced", state("1:4"));
    reads.expect(Path::new("raced"), || {
        put(&disk, "raced", state("1:5"));
        true
    });
    put(&disk, "repaired", state("1:6"));
    reads.expect(Path::new("repaired"), || false);
    let paths = [
        "kept", "edited", "removed", "denied", "unknown", "raced", "repaired",
    ];
    let expected = paths.map(|path| reads.expected(Path::new(path)));
    assert_eq!(expected, [true, false, true, false, false, false, false]);
}
