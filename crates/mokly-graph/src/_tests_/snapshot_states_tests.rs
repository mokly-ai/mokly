//! A recording snapshot takes the state of a file before the first read of its content.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_source_interface::read_evidence::ReadBaseline;
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::source_snapshot::SourceSnapshot;

type Calls = Arc<Mutex<Vec<String>>>;

fn call(calls: &Calls, name: &str, path: &Path) {
    let path = path.file_name().unwrap().to_string_lossy();
    calls.lock().unwrap().push(format!("{name} {path}"));
}

/// Only `/repo/absent` does not exist, and `/repo/folder` is a directory.
fn source(calls: &Calls) -> Unimock {
    let [read, digest, project] = [calls.clone(), calls.clone(), calls.clone()];
    Unimock::new((
        SourceTreeMock::observe_inputs
            .each_call(matching!(_))
            .answers(&|_, _, _| Ok(())),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                call(&read, "read", path);
                Ok(b"text".to_vec())
            })),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                call(&digest, "digest", path);
                Ok("digest".into())
            })),
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                call(&project, "project", path);
                let kind = if path == Path::new("/repo/folder") {
                    FileKind::Directory
                } else {
                    FileKind::File
                };
                Ok((path != Path::new("/repo/absent")).then(|| Node {
                    identity: path.into(),
                    lexical_kind: kind,
                    kind,
                }))
            })),
    ))
    .no_verify_in_drop()
}

fn states(calls: &Calls) -> Arc<ReadStates> {
    let calls = calls.clone();
    Arc::new(ReadStates::new(Arc::new(Unimock::new(
        FileStatesMock::state
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                call(&calls, "state", path);
                Ok(Some(FileState::new("1:1", 4, 100)))
            })),
    ))))
}

#[test]
fn the_first_lookup_or_read_of_a_file_records_its_state_once() {
    let calls = Calls::default();
    let states = states(&calls);
    let snapshot: &dyn SourceTree =
        &SourceSnapshot::new(Arc::new(source(&calls))).recording(Some(states.clone()));
    snapshot.read(Path::new("/repo/read")).unwrap();
    snapshot.digest(Path::new("/repo/read")).unwrap();
    snapshot.digest(Path::new("/repo/digested")).unwrap();
    snapshot.read(Path::new("/repo/digested")).unwrap();
    snapshot.project(Path::new("/repo/found")).unwrap();
    snapshot.read(Path::new("/repo/found")).unwrap();
    snapshot.project(Path::new("/repo/folder")).unwrap();
    snapshot.project(Path::new("/repo/absent")).unwrap();
    assert_eq!(
        *calls.lock().unwrap(),
        [
            "state read",
            "read read",
            "state digested",
            "digest digested",
            "read digested",
            "project found",
            "state found",
            "read found",
            "project folder",
            "project absent",
        ]
    );
    assert!(!states.changed(Path::new("/repo/read")));
    assert!(!states.changed(Path::new("/repo/folder")));
    assert!(states.changed(Path::new("/repo/absent")));
}

/// The core digest of each file is `digest`.
#[test]
fn a_file_changed_when_a_compiler_read_only_other_bytes() {
    let calls = Calls::default();
    let states = states(&calls);
    let snapshot: &dyn SourceTree =
        &SourceSnapshot::new(Arc::new(source(&calls))).recording(Some(states.clone()));
    for (name, versions, changed) in [
        ("same", vec!["digest"], false),
        ("other", vec!["old"], true),
        ("both", vec!["old", "digest"], false),
        ("none", vec![], false),
    ] {
        let path = Path::new("/repo").join(name);
        let versions: BTreeSet<_> = versions
            .into_iter()
            .map(|digest| ReadBaseline::Late(digest.into()))
            .collect();
        snapshot.digest(&path).unwrap();
        snapshot.observe_inputs(&path, &versions).unwrap();
        assert_eq!(states.changed(&path), changed, "{name}");
    }
}
