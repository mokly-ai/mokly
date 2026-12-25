//! Captured native batches prove pruned traversal and stable observer ownership.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedRoot, RootConfig};
use mokly_source_interface::tree::{Child, FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::backend::{DirectoryWatch, DirectoryWatchMock, WatchFactoryMock};
use crate::observer::Observer;
use crate::plan::Plan;

use super::NativeObserver;

pub(super) fn paths(values: &[&str]) -> BTreeSet<PathBuf> {
    values.iter().map(|value| path(value)).collect()
}

pub(super) fn path(value: &str) -> PathBuf {
    if cfg!(windows) {
        PathBuf::from(value.replace('/', "\\"))
    } else {
        PathBuf::from(value)
    }
}

pub(super) fn config() -> ResolvedConfig {
    ResolvedConfig {
        input: Config::default(),
        file: path("/repo/mokly.config.json"),
        repo_root: path("/repo"),
        modules: Default::default(),
        authored_inputs: vec![],
        roots: vec![ResolvedRoot {
            directory: path("/repo/specs"),
            identity: path("/repo/specs"),
            input: RootConfig {
                dir: "specs".into(),
                files: None,
                path: None,
                transparent: None,
            },
            storybook: Default::default(),
        }],
    }
}

#[test]
fn exact_files_extend_one_observer_without_rewatching_existing_directories() {
    let listed = Arc::new(Mutex::new(BTreeSet::new()));
    let record = listed.clone();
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
            .answers_arc(Arc::new(move |_, directory: &Path| {
                record.lock().unwrap().insert(directory.to_owned());
                if directory != path("/repo/specs") {
                    return Ok(vec![]);
                }
                Ok([
                    ("src", FileKind::Directory),
                    ("target", FileKind::Directory),
                    ("linked", FileKind::Symlink),
                ]
                .map(|(name, kind)| Child {
                    name: name.into(),
                    kind,
                })
                .into())
            })),
    )));
    let watch = Unimock::new((
        DirectoryWatchMock::update.next_call(matching!((add, remove) if **add == paths(&["/repo", "/repo/specs", "/repo/specs/src"]) && remove.is_empty())).returns(Ok(paths(&["/repo", "/repo/specs", "/repo/specs/src"]))),
        DirectoryWatchMock::update.next_call(matching!((add, remove) if **add == paths(&["/repo/assets"]) && remove.is_empty())).returns(Ok(paths(&["/repo/assets"]))),
        DirectoryWatchMock::update.next_call(matching!((add, _) if add.contains(&path("/repo/specs/target")))).returns(Ok(paths(&["/repo/specs/target"]))),
    ));
    let factory = Arc::new(Unimock::new(
        WatchFactoryMock::create
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                Ok(Box::new(watch.clone()) as Box<dyn DirectoryWatch>)
            }))
            .n_times(1),
    ));
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    let observer: &dyn Observer = &NativeObserver::with_factory(tree, &plan, factory).unwrap();
    plan.resources(&BTreeSet::from(["specs/src/image.svg".into()]));
    observer.replace(&plan).unwrap();
    plan.resources(&BTreeSet::from(["assets/image.svg".into()]));
    observer.replace(&plan).unwrap();
    observer.replace(&plan).unwrap();
    observer.rescan(&plan).unwrap();
    plan.resources(&BTreeSet::from(["specs/target/image.svg".into()]));
    observer.rescan(&plan).unwrap();
    observer.close();
    observer.replace(&plan).unwrap();
    assert_eq!(
        *listed.lock().unwrap(),
        paths(&["/repo/specs", "/repo/specs/src"]),
        "the scan of a root enters no denied directory, also above an exact input"
    );
}
