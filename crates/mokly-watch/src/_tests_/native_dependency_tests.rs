//! External exact inputs retain their own boundaries and advisory attachment failures.
//! A canonical cache namespace can lie outside the OS cache without denying its siblings.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::backend::{DirectoryWatch, DirectoryWatchMock, PartialUpdate, WatchFactoryMock};
use crate::error::Error;
use crate::event::{Event, Kind};
use crate::native::NativeObserver;
use crate::observer::Observer;
use crate::plan::Plan;

use super::native_registration_tests::{config, path, paths};
use crate::plan_templates_tests::plan as templates;

fn tree(walks: Arc<Mutex<BTreeSet<PathBuf>>>) -> Arc<dyn SourceTree> {
    Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, candidate| {
                Ok(Some(Node {
                    identity: if candidate == path("/deps/node_modules/theme/alias") {
                        path("/escaped")
                    } else {
                        candidate.into()
                    },
                    kind: FileKind::Directory,
                    lexical_kind: FileKind::Directory,
                }))
            }),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, directory| {
                walks.lock().unwrap().insert(directory.into());
                Ok(vec![])
            })),
    )))
}

fn plan() -> Plan {
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    let files = [
        "/deps/node_modules/theme/tokens.css",
        "/deps/node_modules/theme/alias/child.css",
        "/deps/node_modules/theme/escaped.css",
        "/nested/node_modules/pkg/package.json",
        "/cache/mokly/cache.css",
        "/shared/install/theme/tokens.css",
        "/shared/mokly/base/cache.css",
        "/outside/escaped.svg",
    ]
    .map(str::to_owned)
    .into();
    let roots = BTreeMap::from([
        (
            "/deps/node_modules/theme/tokens.css".into(),
            path("/deps/node_modules"),
        ),
        (
            "/deps/node_modules/theme/alias/child.css".into(),
            path("/deps/node_modules"),
        ),
        (
            "/nested/node_modules/pkg/package.json".into(),
            path("/nested/node_modules"),
        ),
        ("/cache/mokly/cache.css".into(), path("/cache/mokly")),
        (
            "/shared/install/theme/tokens.css".into(),
            path("/shared/install"),
        ),
        ("/shared/mokly/base/cache.css".into(), path("/shared/mokly")),
        (
            "/nested/node_modules/pkg/lib".into(),
            path("/nested/node_modules"),
        ),
    ]);
    plan.resolution(
        &files,
        &BTreeMap::from([("/nested/node_modules/pkg/lib".into(), BTreeSet::new())]),
        &roots,
        Some(&path("/cache")),
        Some(&path("/shared/mokly")),
    );
    plan
}

#[test]
fn external_registrations_are_confined_per_input_and_refresh_changed_boundaries() {
    let calls = Arc::new(Mutex::new(Vec::new()));
    let captured = calls.clone();
    let watch = Unimock::new(
        DirectoryWatchMock::update
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, add, remove| {
                captured.lock().unwrap().push((add.clone(), remove.clone()));
                Ok(add.clone())
            })),
    );
    let factory = Arc::new(Unimock::new(
        WatchFactoryMock::create
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                Ok(Box::new(watch.clone()) as Box<dyn DirectoryWatch>)
            })),
    ));
    let mut plan = plan();
    let walks = Arc::new(Mutex::new(BTreeSet::new()));
    let observer = NativeObserver::with_factory(tree(walks.clone()), &plan, factory).unwrap();
    let registered: BTreeSet<_> = calls
        .lock()
        .unwrap()
        .iter()
        .flat_map(|(add, _)| add.iter().cloned())
        .collect();
    assert_eq!(
        registered,
        paths(&[
            "/repo",
            "/repo/specs",
            "/deps/node_modules",
            "/deps/node_modules/theme",
            "/nested/node_modules",
            "/nested/node_modules/pkg",
            "/nested/node_modules/pkg/lib",
            "/shared/install",
            "/shared/install/theme",
        ])
    );
    assert_eq!(*walks.lock().unwrap(), paths(&["/repo/specs"]));
    for escaped in [
        "/deps/node_modules/theme/escaped.css",
        "/cache/mokly/cache.css",
        "/shared/mokly/base/cache.css",
        "/outside/escaped.svg",
    ] {
        assert_eq!(plan.classify(&Event::new(path(escaped), Kind::File)), None);
    }
    let files = BTreeSet::from([
        "/deps/node_modules/theme/tokens.css".into(),
        "/deps/node_modules/theme/alias/child.css".into(),
    ]);
    plan.resolution(
        &files,
        &BTreeMap::new(),
        &BTreeMap::from([
            (
                "/deps/node_modules/theme/tokens.css".into(),
                path("/deps/node_modules/theme"),
            ),
            (
                "/deps/node_modules/theme/alias/child.css".into(),
                path("/deps/node_modules/theme"),
            ),
        ]),
        Some(Path::new("/cache")),
        None,
    );
    observer.replace(&plan).unwrap();
    assert_eq!(
        calls.lock().unwrap().last().unwrap().1,
        paths(&["/deps/node_modules"])
    );
    assert!(!observer.observes(&path("/deps/node_modules")));
    assert!(observer.observes(&path("/deps/node_modules/theme")));
    let alias = "/deps/node_modules/theme/tokens.css";
    assert!(!observer.observes(&path(alias)));
    plan.resolution(
        &BTreeSet::new(),
        &BTreeMap::from([(alias.into(), BTreeSet::new())]),
        &BTreeMap::from([(alias.into(), path("/deps/node_modules/theme"))]),
        Some(Path::new("/cache")),
        None,
    );
    observer.replace(&plan).unwrap();
    assert!(observer.observes(&path(alias)));
    observer.close();
}

#[test]
fn external_attachment_failure_warns_without_blocking_startup_or_adoption() {
    for initial in [false, true] {
        let watch = Unimock::new(
            DirectoryWatchMock::update
                .each_call(matching!(_, _))
                .answers(&|_, add, _| {
                    if add
                        .iter()
                        .any(|candidate| !candidate.starts_with(path("/repo")))
                    {
                        Err(PartialUpdate {
                            attached: paths(&["/nested/node_modules"]),
                            error: Error::Observer {
                                source: notify::Error::generic("external attachment failed"),
                            },
                        })
                    } else {
                        Ok(add.clone())
                    }
                }),
        );
        let factory = Arc::new(Unimock::new(
            WatchFactoryMock::create
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    Ok(Box::new(watch.clone()) as Box<dyn DirectoryWatch>)
                })),
        ));
        let plan = plan();
        let base = if initial {
            plan.clone()
        } else {
            Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap()
        };
        let result = NativeObserver::with_factory(tree(Arc::default()), &base, factory);
        assert!(result.is_ok(), "external attachment must preserve startup");
        let observer = result.unwrap();
        let adoption = if initial {
            Ok(())
        } else {
            observer.replace(&plan)
        };
        let repository_observed = observer.observes(&path("/repo"));
        let external_observed = observer.observes(&path("/deps/node_modules"));
        let attached_beside_the_failure = observer.observes(&path("/nested/node_modules"));
        let errors = observer.take();
        observer.close();
        assert!(
            adoption.is_ok(),
            "external attachment must preserve adoption"
        );
        assert!(repository_observed);
        assert!(!external_observed);
        assert!(attached_beside_the_failure);
        assert_eq!(errors.len(), 1);
        assert!(matches!(&errors[0], Err(Error::Observer { .. })));
    }
}

/// Serve starts where a template import reads more folders than the platform can watch.
#[test]
fn a_failed_watch_of_a_template_folder_warns_without_blocking_startup() {
    let watch = Unimock::new(
        DirectoryWatchMock::update
            .each_call(matching!(_, _))
            .answers(&|_, add, _| {
                if add.contains(&path("/repo/library/kit/c")) {
                    let source = notify::Error::generic("no watch left");
                    return Err(PartialUpdate {
                        attached: paths(&["/repo/library/kit"]),
                        error: Error::Observer { source },
                    });
                }
                Ok(add.clone())
            }),
    );
    let factory = Arc::new(Unimock::new(
        WatchFactoryMock::create
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                Ok(Box::new(watch.clone()) as Box<dyn DirectoryWatch>)
            })),
    ));
    let plan = templates();
    let observer = NativeObserver::with_factory(tree(Arc::default()), &plan, factory).unwrap();
    assert!(observer.observes(&path("/repo/specs")));
    assert!(observer.observes(&path("/repo/library/kit")));
    assert!(!observer.observes(&path("/repo/library/kit/c")));
    assert!(matches!(observer.take()[..], [Err(Error::Observer { .. })]));
    observer.close();
}
