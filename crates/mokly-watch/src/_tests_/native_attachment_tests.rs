//! A refused watch of a template folder gives one warning and never takes a watch that Serve needs.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::backend::{DirectoryWatch, DirectoryWatchMock, PartialUpdate, WatchFactoryMock};
use crate::error::Error;
use crate::native::NativeObserver;
use crate::observer::Observer;
use crate::plan::Plan;
use crate::plan_templates_tests::plan;

/// A platform that keeps at most `limit` watches.
struct Platform {
    limit: usize,
    watched: BTreeSet<PathBuf>,
}

fn observer(plan: &Plan, limit: usize) -> (NativeObserver, Arc<Mutex<Platform>>) {
    let watched = BTreeSet::new();
    let platform = Arc::new(Mutex::new(Platform { limit, watched }));
    let state = platform.clone();
    let watch = Unimock::new(
        DirectoryWatchMock::update
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, add, remove| {
                let mut platform = state.lock().unwrap();
                platform.watched.retain(|path| !remove.contains(path));
                let mut attached = BTreeSet::new();
                for path in add {
                    if platform.watched.len() >= platform.limit {
                        let source = notify::Error::generic("no watch left");
                        let error = Error::Observer { source };
                        return Err(PartialUpdate { attached, error });
                    }
                    platform.watched.insert(path.clone());
                    attached.insert(path.clone());
                }
                Ok(attached)
            })),
    );
    let factory = Arc::new(Unimock::new(
        WatchFactoryMock::create
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                Ok(Box::new(watch.clone()) as Box<dyn DirectoryWatch>)
            })),
    ));
    let tree = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind: FileKind::Directory,
                    kind: FileKind::Directory,
                }))
            }),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers(&|_, _| Ok(vec![])),
    )));
    let observer = NativeObserver::with_factory(tree, plan, factory).unwrap();
    (observer, platform)
}

/// The watches that Serve needs for the plan without a template import.
fn required() -> BTreeSet<PathBuf> {
    [
        "/repo",
        "/repo/dist",
        "/repo/dist/catalogue",
        "/repo/specs",
        "/repo/tokens",
        "/repo/assets",
    ]
    .map(PathBuf::from)
    .into()
}

#[test]
fn a_refused_watch_of_a_template_folder_warns_once_until_it_succeeds() {
    let plan = plan();
    let (observer, platform) = observer(&plan, required().len());
    assert!(required().iter().all(|path| observer.observes(path)));
    assert!(matches!(observer.take()[..], [Err(Error::Observer { .. })]));
    let folder = Path::new("/repo/library/kit");
    for _ in 0..2 {
        observer.rescan(&plan).unwrap();
        assert!(!observer.observes(folder));
        assert!(observer.take().is_empty(), "the same refusal");
    }
    platform.lock().unwrap().limit = usize::MAX;
    observer.rescan(&plan).unwrap();
    assert!(observer.observes(folder));
    assert!(observer.take().is_empty());
    observer.close();
}

#[test]
fn the_watches_of_template_folders_make_room_for_a_required_one() {
    let mut plan = plan();
    let (observer, platform) = observer(&plan, usize::MAX);
    let all = platform.lock().unwrap().watched.len();
    platform.lock().unwrap().limit = all;
    assert!(observer.take().is_empty());
    plan.resolution(
        &BTreeSet::from(["styles/tokens.css".into()]),
        &Default::default(),
        &Default::default(),
        None,
        None,
    );
    observer.replace(&plan).unwrap();
    assert!(observer.observes(Path::new("/repo/styles")));
    assert!(required().iter().all(|path| observer.observes(path)));
    let watched = platform.lock().unwrap().watched.clone();
    assert!(watched.iter().all(|path| observer.observes(path)));
    assert!(matches!(observer.take()[..], [Err(Error::Observer { .. })]));
    observer.close();
}
