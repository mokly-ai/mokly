//! A directory that Serve cannot read blocks no watch of another input.

use std::collections::BTreeSet;
use std::io;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use mokly_css::dependencies::{DirectoryDependency, PluginInput};
use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{Child, FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::backend::{DirectoryWatch, DirectoryWatchMock, WatchFactoryMock};
use crate::observer::Observer;
use crate::plan::Plan;

use super::NativeObserver;
use super::native_registration_tests::{config, path};

/// `/repo/specs/added` exists from stage 1. From stage 2, `/repo/specs/added/locked` and the
/// PostCSS root `/repo/content` exist, and no listing of them succeeds.
fn tree(stage: Arc<AtomicUsize>) -> Arc<dyn SourceTree> {
    Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.into(),
                    kind: FileKind::Directory,
                    lexical_kind: FileKind::Directory,
                }))
            }),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, directory: &Path| {
                let stage = stage.load(Ordering::SeqCst);
                let locked = [path("/repo/content"), path("/repo/specs/added/locked")];
                if locked.iter().any(|path| path == directory) {
                    return Err(SourceError::Io {
                        operation: "children",
                        path: directory.into(),
                        source: io::Error::from(if stage == 2 {
                            io::ErrorKind::PermissionDenied
                        } else {
                            io::ErrorKind::NotFound
                        }),
                    });
                }
                let names: &[&str] = if directory == path("/repo/specs") && stage > 0 {
                    &["added"]
                } else if directory == path("/repo/specs/added") && stage == 2 {
                    &["locked"]
                } else {
                    &[]
                };
                let child = |name: &&str| Child {
                    name: (*name).into(),
                    kind: FileKind::Directory,
                };
                Ok(names.iter().map(child).collect())
            })),
    )))
}

/// Stage 2 starts when `/repo/specs/added` registers.
fn observer(plan: &Plan, stage: &Arc<AtomicUsize>) -> NativeObserver {
    let current = stage.clone();
    let factory = Unimock::new(
        WatchFactoryMock::create
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                let stage = current.clone();
                Ok(Box::new(Unimock::new(
                    DirectoryWatchMock::update
                        .each_call(matching!(_, _))
                        .answers_arc(Arc::new(move |_, add, _| {
                            if add.contains(&path("/repo/specs/added")) {
                                stage.store(2, Ordering::SeqCst);
                            }
                            Ok(add.clone())
                        })),
                )) as Box<dyn DirectoryWatch>)
            })),
    );
    NativeObserver::with_factory(tree(stage.clone()), plan, Arc::new(factory)).unwrap()
}

/// A plan with the PostCSS root `/repo/content`.
fn plan() -> Plan {
    let content = [DirectoryDependency {
        path: "content".into(),
        glob: "*.txt".into(),
        origin: PluginInput {
            import: None,
            plugin: "fixture".into(),
            stylesheet: "style.css".into(),
        },
    }];
    Plan::new(&config(), &[], &content, &BTreeSet::new()).unwrap()
}

/// An update that needs one more directory than `plan`.
fn attaches_another_input(observer: &NativeObserver, mut plan: Plan) {
    plan.resources(&BTreeSet::from(["assets/image.svg".into()]));
    observer.replace(&plan).unwrap();
    assert!(observer.observes(&path("/repo/assets")));
    assert!(!observer.observes(&path("/repo/specs/added/locked")));
}

#[test]
fn a_late_directory_that_cannot_be_read_stays_out_of_later_updates() {
    let stage = Arc::new(AtomicUsize::new(0));
    let plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    let observer = observer(&plan, &stage);
    stage.store(1, Ordering::SeqCst);
    assert!(observer.rescan(&plan).is_err());
    attaches_another_input(&observer, plan);
}

#[test]
fn an_update_does_not_look_for_a_root_outside_its_new_watches() {
    let stage = Arc::new(AtomicUsize::new(0));
    let plan = plan();
    let observer = observer(&plan, &stage);
    stage.store(2, Ordering::SeqCst);
    attaches_another_input(&observer, plan);
}
