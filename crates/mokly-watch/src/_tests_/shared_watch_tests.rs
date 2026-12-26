//! `/repo/link` and `/repo/real` lead to one directory, and `/repo/src` has a pruned child.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use notify::event::{CreateKind, Flag};
use notify::{Event, EventKind};
use unimock::{MockFn, Unimock, matching};

use super::{SharedEvents, SharedPaths, SharedWatch};
use crate::backend::{DirectoryWatch, DirectoryWatchMock, NativeEvents, PartialUpdate};
use crate::error::Error;

fn paths(names: &[&str]) -> BTreeSet<PathBuf> {
    names.iter().map(PathBuf::from).collect()
}

#[derive(Default)]
struct Received(Mutex<Vec<Vec<PathBuf>>>);

impl NativeEvents for Received {
    fn send(&self, event: notify::Result<Event>) {
        self.0.lock().unwrap().push(event.unwrap().paths);
    }
}

fn shared(watch: Unimock) -> SharedWatch {
    SharedWatch {
        watch: Box::new(watch),
        paths: Arc::new(SharedPaths::default()),
        targets: BTreeMap::new(),
        registered: BTreeSet::new(),
        tree: Arc::new(Unimock::new(
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, path| {
                    Ok(Some(Node {
                        identity: match path.to_str() {
                            Some("/repo/link") => "/repo/real".into(),
                            _ => path.into(),
                        },
                        kind: FileKind::Directory,
                        lexical_kind: FileKind::Directory,
                    }))
                }),
        )),
    }
}

#[test]
fn an_event_has_every_attached_name_and_none_outside_an_attached_directory() {
    let mut watch = shared(Unimock::new(
        DirectoryWatchMock::update
            .next_call(matching!(_, _))
            .answers(&|_, add, _| Ok(add.clone())),
    ));
    let add = paths(&["/repo", "/repo/link", "/repo/real", "/repo/src"]);
    assert_eq!(watch.update(&add, &BTreeSet::new()).unwrap(), add);
    let received = Arc::new(Received::default());
    let events = SharedEvents {
        paths: watch.paths.clone(),
        events: received.clone(),
    };
    let created = Event::new(EventKind::Create(CreateKind::File));
    let rescan = Event::new(EventKind::Other).set_flag(Flag::Rescan);
    for (event, path, expected) in [
        (
            &created,
            "/repo/real/a",
            &["/repo/link/a", "/repo/real/a"][..],
        ),
        (&created, "/repo/real", &["/repo/link", "/repo/real"]),
        (&created, "/repo/src/dist", &["/repo/src/dist"]),
        (&created, "/repo/src/dist/a", &[]),
        (&rescan, "/repo/src/dist", &["/repo/src/dist"]),
        (&rescan, "/", &["/"]),
    ] {
        events.send(Ok(event.clone().add_path(path.into())));
        let seen: Vec<_> = received.0.lock().unwrap().drain(..).flatten().collect();
        assert_eq!(
            seen,
            expected.iter().map(PathBuf::from).collect::<Vec<_>>(),
            "{path}"
        );
    }
    events.send(Ok(rescan));
    assert_eq!(*received.0.lock().unwrap(), [Vec::<PathBuf>::new()]);
}

/// Each step of the plan with the batch that it sends: the additions, the removals, and whether
/// the removals fail.
type Step<'a> = (
    &'a [&'a str],
    &'a [&'a str],
    &'a [&'a str],
    &'a [&'a str],
    bool,
);

fn check(steps: &[Step<'_>]) -> SharedWatch {
    let batches = Arc::new(Mutex::new(Vec::new()));
    let (sent, fails) = (batches.clone(), Arc::new(Mutex::new(false)));
    let failing = fails.clone();
    let mut watch = shared(Unimock::new(
        DirectoryWatchMock::update
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, add, remove| {
                sent.lock().unwrap().push((add.clone(), remove.clone()));
                if *failing.lock().unwrap() {
                    return Err(PartialUpdate {
                        attached: add | remove,
                        error: Error::Rescan,
                    });
                }
                Ok(add.clone())
            })),
    ));
    for (add, remove, new, ended, fail) in steps {
        *fails.lock().unwrap() = *fail;
        let attached = match watch.update(&paths(add), &paths(remove)) {
            Ok(attached) if !fail => attached,
            Err(partial) if *fail => partial.attached,
            other => panic!("{other:?}"),
        };
        assert_eq!(attached, paths(add));
        assert_eq!(
            batches.lock().unwrap().pop().unwrap(),
            (paths(new), paths(ended))
        );
    }
    watch
}

#[test]
fn a_shared_watch_ends_with_its_last_path_and_a_failed_removal_is_tried_again() {
    let watch = check(&[
        (
            &["/repo/link", "/repo/real"],
            &[],
            &["/repo/real"],
            &[],
            false,
        ),
        (&[], &["/repo/real"], &[], &[], false),
        (&[], &["/repo/link"], &[], &["/repo/real"], true),
        (&[], &[], &[], &["/repo/real"], false),
        (&[], &[], &[], &[], false),
    ]);
    assert!(watch.paths.names("/repo/real/a".as_ref()).is_empty());
}

#[test]
fn a_replaced_directory_gets_a_new_watch() {
    check(&[
        (&["/repo/real"], &[], &["/repo/real"], &[], false),
        (
            &["/repo/real"],
            &["/repo/real"],
            &["/repo/real"],
            &["/repo/real"],
            false,
        ),
        (&["/repo/link"], &[], &[], &[], false),
    ]);
}

/// The platform follows the link `/repo/link`, which was a directory when it got its watch.
#[test]
fn a_removed_directory_that_became_a_link_does_not_end_the_watch_of_its_target() {
    let mut watch = check(&[(&["/repo/real"], &[], &["/repo/real"], &[], false)]);
    watch.registered.insert("/repo/link".into());
    for (remove, registered) in [
        (&[][..], &["/repo/link", "/repo/real"][..]),
        (&["/repo/real"], &["/repo/link"]),
    ] {
        watch.update(&BTreeSet::new(), &paths(remove)).unwrap();
        assert_eq!(watch.registered, paths(registered));
    }
}
