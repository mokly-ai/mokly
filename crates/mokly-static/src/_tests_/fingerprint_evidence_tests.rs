//! Controlled read/capture order and conflicting versions need no clocks or filesystem.

use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_graph::source_snapshot::SourceSnapshot;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::read_evidence::{FileIdentity, ReadBaseline};
use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::error::Error;
use crate::fingerprint::{CapturedTree, InputTree};

fn fixture() -> (Arc<CapturedTree>, Arc<Mutex<String>>) {
    let version = Arc::new(Mutex::new(String::from("old")));
    let current = version.clone();
    let live = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            }),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| Ok(current.lock().unwrap().clone()))),
    ));
    (Arc::new(CapturedTree::new(Arc::new(live))), version)
}

#[test]
fn observed_bytes_are_checked_before_callbacks_even_when_the_snapshot_has_old_bytes() {
    for already_captured in [false, true] {
        let (tree, version) = fixture();
        let path = Path::new("/repo/tokens.txt");
        if already_captured {
            assert_eq!(tree.digest(path).unwrap(), "old");
        }
        let snapshot = SourceSnapshot::new(tree.clone());
        snapshot
            .observe_input(path, &ReadBaseline::ObservedWholeFile("old".into()))
            .unwrap();
        *version.lock().unwrap() = "new".into();
        assert!(
            matches!(tree.capture(Path::new("/repo"), &[], &Default::default(), &Default::default()), Err(Error::InputsChanged { path: changed }) if changed == path)
        );
    }
}

#[test]
fn a_late_baseline_never_overwrites_an_observed_version_or_completes_coverage() {
    let (tree, version) = fixture();
    let path = Path::new("/selected/node_modules/plugin/helper.cjs");
    tree.observe_input(path, &ReadBaseline::ObservedWholeFile("old".into()))
        .unwrap();
    *version.lock().unwrap() = "new".into();
    tree.observe_input(path, &ReadBaseline::Late("new".into()))
        .unwrap();
    tree.observe_input(path, &ReadBaseline::ObservedWholeFile("new".into()))
        .unwrap();
    assert!(
        matches!(tree.capture(Path::new("/repo"), &[], &Default::default(), &Default::default()), Err(Error::InputsChanged { path: changed }) if changed == path)
    );
}

#[test]
fn only_another_read_rechecks_a_module_that_a_plugin_loaded() {
    let path = Path::new("/repo/tools/color.cjs");
    let loaded = ReadBaseline::Loaded("old".into());
    let unread = CapturedTree::new(Arc::new(Unimock::new(())));
    unread.observe_input(path, &loaded).unwrap();
    unread.verify().unwrap();

    let (tree, version) = fixture();
    tree.observe_input(path, &loaded).unwrap();
    tree.observe_input(path, &ReadBaseline::Late("old".into()))
        .unwrap();
    tree.verify().unwrap();
    *version.lock().unwrap() = "new".into();
    assert!(
        matches!(tree.verify(), Err(Error::InputsChanged { path: changed }) if changed == path)
    );
}

#[test]
fn opaque_reads_keep_late_capture_but_later_edits_still_fail() {
    let (tree, version) = fixture();
    let path = Path::new("/repo/opaque.txt");
    *version.lock().unwrap() = "after-opaque-read".into();
    tree.observe_input(path, &ReadBaseline::Late("after-opaque-read".into()))
        .unwrap();
    tree.capture(
        Path::new("/repo"),
        &[],
        &Default::default(),
        &Default::default(),
    )
    .unwrap();
    tree.verify().unwrap();
    *version.lock().unwrap() = "after-capture".into();
    assert!(
        matches!(tree.verify(), Err(Error::InputsChanged { path: changed }) if changed == path)
    );
}

#[test]
fn worker_replacement_and_cache_replay_do_not_erase_earlier_observations() {
    let (tree, version) = fixture();
    let path = Path::new("/repo/tokens.txt");
    let cached = ReadBaseline::ObservedWholeFile("old".into());
    tree.observe_input(path, &cached).unwrap();
    tree.capture(
        Path::new("/repo"),
        &[],
        &Default::default(),
        &Default::default(),
    )
    .unwrap();
    *version.lock().unwrap() = "replacement".into();
    tree.observe_input(path, &ReadBaseline::ObservedWholeFile("replacement".into()))
        .unwrap();
    tree.observe_input(path, &cached).unwrap();
    assert!(matches!(tree.verify(), Err(Error::InputsChanged { .. })));
}

#[test]
fn a_changed_base_read_fails_the_check_of_the_base_only_and_reads_no_head_path() {
    let tree = CapturedTree::new(Arc::new(Unimock::new(())));
    let observe = |digest: &str| {
        tree.observe_pinned_input(
            Path::new("/base/tokens.txt"),
            Path::new("tokens.txt"),
            &ReadBaseline::ObservedWholeFile(digest.into()),
            Some("base"),
        )
    };
    observe("base").unwrap();
    tree.verify_base().unwrap();
    assert!(
        matches!(observe("changed"), Err(SourceError::BaseChanged { path }) if path == Path::new("tokens.txt"))
    );
    tree.verify().unwrap();
    assert!(
        matches!(tree.verify_base(), Err(Error::BaseChanged { path }) if path == Path::new("tokens.txt"))
    );
}

#[test]
fn a_write_to_the_base_copy_after_its_read_fails_the_check_of_the_base_only() {
    let path = Path::new("/base/tokens.txt");
    for written in [false, true] {
        let live = Unimock::new((
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, path| {
                    Ok(Some(Node {
                        identity: path.into(),
                        lexical_kind: FileKind::File,
                        kind: FileKind::File,
                    }))
                }),
            SourceTreeMock::file_object
                .each_call(matching!(_))
                .answers(&|_, _| Ok(Some("object".into()))),
            SourceTreeMock::digest
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    Ok(if written { "new" } else { "old" }.into())
                })),
        ));
        let tree = CapturedTree::new(Arc::new(live));
        let read = ReadBaseline::ObservedFile {
            digest: "old".into(),
            identity: FileIdentity {
                object: "object".into(),
                canonical: Some(path.into()),
            },
        };
        tree.observe_pinned_input(path, Path::new("tokens.txt"), &read, Some("old"))
            .unwrap();
        tree.verify().unwrap();
        match tree.verify_base() {
            Ok(()) => assert!(!written),
            Err(Error::BaseChanged { path }) => {
                assert!(written);
                assert_eq!(path, Path::new("tokens.txt"));
            }
            Err(error) => panic!("{error}"),
        }
    }
}

#[test]
fn equal_bytes_cannot_hide_a_replaced_open_file_object() {
    let object = Arc::new(Mutex::new(String::from("device:old")));
    let current = object.clone();
    let live = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            }),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers(&|_, _| Ok("same-bytes".into())),
        SourceTreeMock::file_object
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                Ok(Some(current.lock().unwrap().clone()))
            })),
    ));
    let tree = CapturedTree::new(Arc::new(live));
    let path = Path::new("/repo/tokens.txt");
    tree.observe_input(
        path,
        &ReadBaseline::ObservedFile {
            digest: "same-bytes".into(),
            identity: FileIdentity {
                object: "device:old".into(),
                canonical: Some(path.into()),
            },
        },
    )
    .unwrap();
    tree.verify().unwrap();
    *object.lock().unwrap() = "device:new".into();
    assert!(matches!(tree.verify(),Err(Error::InputsChanged{path:changed}) if changed==path));
}
