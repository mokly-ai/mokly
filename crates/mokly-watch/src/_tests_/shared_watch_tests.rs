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
        (&rescan, "/repo/src/dist", &[]),
        (&rescan, "/repo/src", &["/repo/src"]),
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

#[test]
fn a_shared_watch_ends_with_its_last_path_and_a_failed_removal_keeps_that_path() {
    let real = paths(&["/repo/real"]);
    fn is_real(batch: &BTreeSet<PathBuf>) -> bool {
        *batch == paths(&["/repo/real"])
    }
    let mut watch = shared(Unimock::new((
        DirectoryWatchMock::update
            .next_call(matching!((add, remove) if is_real(add) && remove.is_empty()))
            .answers(&|_, add, _| Ok(add.clone())),
        DirectoryWatchMock::update
            .next_call(matching!((add, remove) if add.is_empty() && remove.is_empty()))
            .answers(&|_, _, _| Ok(BTreeSet::new())),
        DirectoryWatchMock::update
            .next_call(matching!((add, remove) if add.is_empty() && is_real(remove)))
            .answers(&|_, _, remove| {
                Err(PartialUpdate {
                    attached: remove.clone(),
                    error: Error::Rescan,
                })
            }),
        DirectoryWatchMock::update
            .next_call(matching!((add, remove) if add.is_empty() && is_real(remove)))
            .answers(&|_, _, _| Ok(BTreeSet::new())),
    )));
    let none = BTreeSet::new();
    let link = paths(&["/repo/link"]);
    let both = &real | &link;
    assert_eq!(watch.update(&both, &none).unwrap(), both);
    assert_eq!(watch.update(&none, &real).unwrap(), none);
    assert_eq!(watch.update(&none, &link).unwrap_err().attached, link);
    assert_eq!(
        watch.paths.names("/repo/real/a".as_ref()),
        paths(&["/repo/link/a"])
    );
    assert_eq!(watch.update(&none, &link).unwrap(), none);
    assert!(watch.paths.names("/repo/real/a".as_ref()).is_empty());
}
