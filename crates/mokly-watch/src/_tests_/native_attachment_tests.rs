//! A refused watch of a template folder gives one warning and never takes a watch that Serve needs.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use notify::ErrorKind;
use unimock::{MockFn, Unimock, matching};

use crate::backend::{
    Attachment, DirectoryWatch, DirectoryWatchMock, PartialUpdate, WatchFactoryMock,
};
use crate::error::Error;
use crate::native::NativeObserver;
use crate::observer::Observer;
use crate::plan::Plan;
use crate::plan_templates_tests::plan;

/// A platform that keeps at most `limit` watches for all watchers together.
struct Platform {
    limit: usize,
    /// The watches of each watcher.
    watched: Vec<BTreeSet<PathBuf>>,
    /// The next update without an addition removes one watch only, and fails.
    partial: bool,
}

impl Platform {
    fn count(&self) -> usize {
        self.watched.iter().map(BTreeSet::len).sum()
    }

    fn update(
        &mut self,
        watcher: usize,
        add: &BTreeSet<PathBuf>,
        remove: &BTreeSet<PathBuf>,
    ) -> Attachment {
        let failed = |attached, kind| {
            let source = notify::Error::new(kind);
            let error = Error::Observer { source };
            Err(PartialUpdate { attached, error })
        };
        let mut remove = remove.clone();
        if add.is_empty() && std::mem::take(&mut self.partial) {
            let first = remove.pop_first().unwrap();
            self.watched[watcher].remove(&first);
            return failed(remove, ErrorKind::WatchNotFound);
        }
        self.watched[watcher].retain(|path| !remove.contains(path));
        let mut attached = BTreeSet::new();
        for path in add {
            if self.count() >= self.limit && !self.watched[watcher].contains(path) {
                return failed(attached, ErrorKind::MaxFilesWatch);
            }
            self.watched[watcher].insert(path.clone());
            attached.insert(path.clone());
        }
        Ok(attached)
    }
}

fn observer(plan: &Plan, limit: usize) -> (NativeObserver, Arc<Mutex<Platform>>) {
    let platform = Arc::new(Mutex::new(Platform {
        limit,
        watched: Vec::new(),
        partial: false,
    }));
    let state = platform.clone();
    let factory = Arc::new(Unimock::new(
        WatchFactoryMock::create
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                let watcher = state.lock().unwrap().watched.len();
                state.lock().unwrap().watched.push(BTreeSet::new());
                let state = state.clone();
                let watch = DirectoryWatchMock::update
                    .each_call(matching!(_, _))
                    .answers_arc(Arc::new(move |_, add, remove| {
                        state.lock().unwrap().update(watcher, add, remove)
                    }));
                Ok(Box::new(Unimock::new(watch)) as Box<dyn DirectoryWatch>)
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

/// Let `plan` need the folder of `file`, which can lie in the dependency root `/deps`.
fn resolve(plan: &mut Plan, file: &str) {
    plan.resolution(
        &BTreeSet::from([file.into()]),
        &BTreeMap::new(),
        &BTreeMap::from([(file.into(), "/deps/node_modules".into())]),
        Some(Path::new("/cache")),
        None,
    );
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
fn the_watches_of_template_folders_make_room_for_each_other_one() {
    let external = Path::new("/deps/node_modules/theme");
    for partial in [false, true] {
        let mut plan = plan();
        resolve(&mut plan, "/deps/node_modules/theme/tokens.css");
        let (observer, platform) = observer(&plan, usize::MAX);
        assert!(observer.observes(external));
        assert!(observer.take().is_empty());
        {
            let mut platform = platform.lock().unwrap();
            platform.limit = platform.count();
            platform.partial = partial;
        }
        resolve(&mut plan, "styles/tokens.css");
        observer.replace(&plan).unwrap();
        assert!(observer.observes(Path::new("/repo/styles")), "{partial}");
        assert!(observer.observes(external), "{partial}");
        assert!(required().iter().all(|path| observer.observes(path)));
        let watched = platform.lock().unwrap().watched[0].clone();
        assert!(watched.iter().all(|path| observer.observes(path)));
        assert_eq!(watched.len(), platform.lock().unwrap().limit);
        assert!(matches!(observer.take()[..], [Err(Error::Observer { .. })]));
        observer.close();
    }
}

#[test]
fn a_new_watcher_takes_the_place_of_the_template_folders_of_the_last_one() {
    let mut plan = plan();
    let (observer, platform) = observer(&plan, usize::MAX);
    let next = Path::new("/repo/next");
    plan.roots.insert(next.into());
    platform.lock().unwrap().limit = 2 * required().len() + 1;
    observer.replace(&plan).unwrap();
    assert!(observer.observes(next));
    assert!(required().iter().all(|path| observer.observes(path)));
    observer.close();
}
