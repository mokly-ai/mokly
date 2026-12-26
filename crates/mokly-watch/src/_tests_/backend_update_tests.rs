//! Captured batch results preserve attachment state through partial platform failures.

use std::collections::BTreeSet;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use notify::{PathOp, RecursiveMode, UpdatePathsError};
use unimock::{MockFn, Unimock, matching};

use crate::error::Error;

use super::{DirectoryWatch, NotifyWatch, PathUpdatesMock};

fn paths(values: &[&str]) -> BTreeSet<PathBuf> {
    values.iter().map(PathBuf::from).collect()
}

fn failed(
    mut operations: Vec<PathOp>,
    index: usize,
    source: notify::Error,
) -> Box<UpdatePathsError> {
    let remaining = operations.split_off(index + 1);
    Box::new(UpdatePathsError::new(source, operations.pop(), remaining))
}

#[test]
fn an_unknown_applied_prefix_keeps_previous_attachment_state_for_retry() {
    let native = Unimock::new((
        PathUpdatesMock::apply
            .next_call(matching!(_))
            .answers(&|_, _| {
                Err(Box::new(UpdatePathsError::new(
                    notify::Error::generic("batch reply lost"),
                    None,
                    vec![],
                )))
            }),
        PathUpdatesMock::apply
            .next_call(matching!((operations) if operations.len() == 3))
            .answers(&|_, operations| {
                assert!(matches!(&operations[0], PathOp::Unwatch(path) if path == &PathBuf::from("/repo/old")));
                assert!(matches!(&operations[1], PathOp::Watch(path, _) if path == &PathBuf::from("/repo/a")));
                assert!(matches!(&operations[2], PathOp::Watch(path, _) if path == &PathBuf::from("/repo/b")));
                Ok(())
            }),
    ));
    let mut watcher = NotifyWatch {
        watcher: Box::new(native),
        trees: BTreeSet::new(),
        join_trees: false,
        attached: paths(&["/repo/old"]),
        tree: Arc::new(Unimock::new(())),
    };
    let add = paths(&["/repo/a", "/repo/b"]);
    let remove = paths(&["/repo/old"]);

    assert!(watcher.update(&add, &remove).is_err());
    assert_eq!(watcher.attached, remove);
    assert_eq!(watcher.update(&add, &remove).unwrap(), add);
    assert_eq!(watcher.attached, add);
}

#[test]
fn missing_removals_and_vanished_additions_do_not_stop_the_remaining_batch() {
    let native = Unimock::new((
        PathUpdatesMock::apply
            .next_call(matching!((operations) if operations.len() == 5))
            .answers(&|_, operations| Err(failed(operations, 0, notify::Error::watch_not_found()))),
        PathUpdatesMock::apply
            .next_call(matching!((operations) if operations.len() == 4))
            .answers(&|_, operations| Err(failed(operations, 0, notify::Error::path_not_found()))),
        PathUpdatesMock::apply
            .next_call(matching!((operations) if operations.len() == 3))
            .answers(&|_, operations| Err(failed(operations, 1, notify::Error::path_not_found()))),
        PathUpdatesMock::apply
            .next_call(matching!((operations) if operations.len() == 1))
            .returns(Ok(())),
    ));
    let mut watcher = NotifyWatch {
        watcher: Box::new(native),
        trees: BTreeSet::new(),
        join_trees: false,
        attached: paths(&["/repo/old-a", "/repo/old-b"]),
        tree: Arc::new(Unimock::new(
            SourceTreeMock::project
                .next_call(matching!((path) if path == &PathBuf::from("/repo/b")))
                .returns(Ok(None)),
        )),
    };
    let attached = paths(&["/repo/a", "/repo/c"]);
    assert_eq!(
        watcher
            .update(
                &paths(&["/repo/a", "/repo/b", "/repo/c"]),
                &paths(&["/repo/old-a", "/repo/old-b", "/repo/unattached"]),
            )
            .unwrap(),
        attached
    );
    assert_eq!(watcher.attached, attached);
    assert_eq!(
        watcher.update(&attached, &BTreeSet::new()).unwrap(),
        attached
    );
}

#[test]
fn a_directory_that_returns_during_the_batch_is_tried_one_more_time() {
    for returns in [Ok(()), Err(())] {
        let native = Unimock::new((
            PathUpdatesMock::apply
                .next_call(matching!((operations) if operations.len() == 2))
                .answers(&|_, operations| {
                    Err(failed(operations, 0, notify::Error::path_not_found()))
                }),
            PathUpdatesMock::apply
                .next_call(matching!((operations) if operations.len() == 1))
                .returns(Ok(())),
            PathUpdatesMock::apply
                .next_call(matching!((operations) if matches!(&operations[..], [PathOp::Watch(path, _)] if path == &PathBuf::from("/repo/a"))))
                .answers_arc(Arc::new(move |_, operations| match returns {
                    Ok(()) => Ok(()),
                    Err(()) => Err(failed(operations, 0, notify::Error::path_not_found())),
                })),
        ));
        let mut watcher = NotifyWatch {
            watcher: Box::new(native),
            trees: BTreeSet::new(),
            join_trees: false,
            attached: BTreeSet::new(),
            tree: Arc::new(Unimock::new(
                SourceTreeMock::project
                    .next_call(matching!((path) if path == &PathBuf::from("/repo/a")))
                    .returns(Ok(Some(Node {
                        identity: "/repo/a".into(),
                        kind: FileKind::Directory,
                        lexical_kind: FileKind::Directory,
                    }))),
            )),
        };
        let add = paths(&["/repo/a", "/repo/b"]);
        let attached = match returns {
            Ok(()) => add.clone(),
            Err(()) => paths(&["/repo/b"]),
        };
        assert_eq!(watcher.update(&add, &BTreeSet::new()).unwrap(), attached);
        assert_eq!(watcher.attached, attached);
    }
}

#[test]
fn other_failures_keep_the_first_error_and_still_apply_later_operations() {
    let native = Unimock::new((
        PathUpdatesMock::apply
            .next_call(matching!((operations) if operations.len() == 5))
            .answers(&|_, operations| {
                Err(failed(
                    operations,
                    0,
                    notify::Error::generic("first failure"),
                ))
            }),
        PathUpdatesMock::apply
            .next_call(matching!((operations) if operations.len() == 4))
            .answers(&|_, operations| {
                Err(failed(
                    operations,
                    2,
                    notify::Error::generic("second failure"),
                ))
            }),
        PathUpdatesMock::apply
            .next_call(matching!((operations) if operations.len() == 1))
            .returns(Ok(())),
    ));
    let mut watcher = NotifyWatch {
        watcher: Box::new(native),
        trees: BTreeSet::new(),
        join_trees: false,
        attached: paths(&["/repo/old-a", "/repo/old-b"]),
        tree: Arc::new(Unimock::new(
            SourceTreeMock::project
                .next_call(matching!((path) if path == &PathBuf::from("/repo/b")))
                .returns(Ok(Some(Node {
                    identity: "/repo/b".into(),
                    kind: FileKind::Directory,
                    lexical_kind: FileKind::Directory,
                }))),
        )),
    };
    let partial = watcher
        .update(
            &paths(&["/repo/a", "/repo/b", "/repo/c"]),
            &paths(&["/repo/old-a", "/repo/old-b"]),
        )
        .unwrap_err();
    assert!(
        matches!(partial.error, Error::Observer { source } if matches!(&source.kind, notify::ErrorKind::Generic(message) if message == "first failure"))
    );
    assert_eq!(
        partial.attached,
        paths(&["/repo/a", "/repo/c", "/repo/old-a"])
    );
    assert_eq!(
        watcher.attached,
        paths(&["/repo/a", "/repo/c", "/repo/old-a"])
    );
}

/// The watch of `/repo` covers the directories below it. Without it, `/repo/a` covers `/repo/a/b`.
#[test]
fn the_highest_attached_directory_covers_the_ones_below_it() {
    fn modes(operations: &[PathOp]) -> Vec<(PathBuf, Option<bool>)> {
        operations
            .iter()
            .map(|operation| match operation {
                PathOp::Watch(path, config) => (
                    path.clone(),
                    Some(config.recursive_mode() == RecursiveMode::Recursive),
                ),
                other => (other.as_path().to_owned(), None),
            })
            .collect()
    }
    let calls = Arc::new(Mutex::new(Vec::new()));
    let sent = calls.clone();
    let native = Unimock::new(PathUpdatesMock::apply.each_call(matching!(_)).answers_arc(
        Arc::new(move |_, operations| {
            sent.lock().unwrap().push(modes(&operations));
            Ok(())
        }),
    ));
    let mut watcher = NotifyWatch {
        watcher: Box::new(native),
        attached: BTreeSet::new(),
        trees: BTreeSet::new(),
        join_trees: true,
        tree: Arc::new(Unimock::new(())),
    };
    let mut expected = Vec::new();
    for (add, remove, operations) in [
        (
            &["/deps", "/repo", "/repo/a"][..],
            &[][..],
            vec![
                ("/deps", Some(true)),
                ("/repo", Some(true)),
                ("/repo/a", Some(false)),
            ],
        ),
        (&["/repo/a/b"], &[], vec![("/repo/a/b", Some(false))]),
        (
            &[],
            &["/repo"],
            vec![("/repo/a", Some(true)), ("/repo", None)],
        ),
        (&["/repo"], &[], vec![("/repo", Some(true))]),
    ] {
        assert_eq!(
            watcher.update(&paths(add), &paths(remove)).unwrap(),
            paths(add)
        );
        expected.push(
            operations
                .into_iter()
                .map(|(path, mode)| (PathBuf::from(path), mode))
                .collect::<Vec<_>>(),
        );
    }
    assert_eq!(*calls.lock().unwrap(), expected);
}
