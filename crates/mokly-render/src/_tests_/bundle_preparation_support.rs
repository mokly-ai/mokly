//! In-memory source, configuration, and pool boundaries for bundle preparation tests, and the
//! head and base runtimes over them.

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};
use mokly_catalogue::definition_provider::DefinitionProvider;
use mokly_compare::cache_types::Lease;
use mokly_compare::dependency_types::{Resolved, Tier};
use mokly_model::material::digest;
use mokly_sidecar::definitions::Definitions;
use mokly_sidecar::methods::{BundleRequest, Call};
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::results::Module;
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::runtime::Runtime;
use crate::side::BaseSide;

use super::bundle_plan_support::{evidence, result};

pub(super) fn definitions() -> Definitions {
    Definitions {
        screens: vec![],
        pages: vec![],
        use_cases: vec![],
        folders: vec![],
        components: vec![],
        stories: vec![],
        story_registrations: None,
        repository_loads: None,
        diagnostics: vec![],
    }
}

/// Only a watching runtime lists a directory, so the mocks skip their call-count check.
pub(super) fn tree(changed: Arc<AtomicBool>) -> Arc<dyn SourceTree> {
    let read = |path: &Path, changed: bool| match path.file_name().unwrap().to_str().unwrap() {
        "theme.module.css" => b".token {color:red}".to_vec(),
        "input.txt" if changed => b"new".to_vec(),
        _ => b"old".to_vec(),
    };
    let content = changed.clone();
    let tree = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let kind = if path == Path::new("/repo") {
                    Some(FileKind::Directory)
                } else if ["theme.module.css", "postcss.mjs", "input.txt"]
                    .iter()
                    .any(|name| path == Path::new("/repo").join(name))
                {
                    Some(FileKind::File)
                } else {
                    None
                };
                Ok(kind.map(|kind| Node {
                    identity: path.into(),
                    lexical_kind: kind,
                    kind,
                }))
            }),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers(&|_, _| Ok(vec![])),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                Ok(read(path, content.load(Ordering::Relaxed)))
            }))
            .at_least_times(0),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                Ok(digest(&read(path, changed.load(Ordering::Relaxed))))
            }))
            .at_least_times(0),
        SourceTreeMock::observe_inputs
            .each_call(matching!(_, _))
            .answers(&|_, _, _| Ok(()))
            .at_least_times(0),
    ));
    Arc::new(tree.no_verify_in_drop())
}

pub(super) fn config(postcss: bool) -> ResolvedConfig {
    ResolvedConfig {
        input: Config {
            renderer: Some("renderer.ts".into()),
            postcss: postcss.then(|| "postcss.mjs".into()),
            ..Default::default()
        },
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules {
            renderers: vec![Some("renderer.ts".into())],
            postcss_modules: vec![postcss.then(|| "postcss.mjs".into())],
            ..ResolvedModules::default()
        },
        authored_inputs: vec![],
        roots: vec![],
    }
}

/// A leased base side whose extraction lives outside the working repository.
pub(super) fn base_side() -> Arc<BaseSide> {
    Arc::new(BaseSide {
        working_root: "/repo".into(),
        sources: Arc::new(Lease {
            directory: "/cache/base".into(),
            guard: Box::new(Unimock::new(())),
        }),
        dependencies: Resolved {
            tier: Tier::Working,
            node_modules: "/repo/node_modules".into(),
            module_resolution: Default::default(),
            warning: None,
            lease: None,
            repository_roots: vec!["/repo".into()],
        },
        cache_namespace: None,
        identity: "base".into(),
    })
}

/// A head runtime whose source and dependency trees hold no file. It records each pool request.
/// Its pool answers one plain bundle whose renderer imports no stylesheet. A side may skip a
/// tree, and an attempt may release no context, so the mocks skip their call-count check.
pub(super) fn head(calls: Arc<Mutex<Vec<Call>>>) -> Runtime {
    let pool = Unimock::new((
        PoolMock::request
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, call| {
                calls.lock().unwrap().push(call.clone());
                Ok(match call {
                    Call::Bundle(_) => {
                        let mut reply = result(None, evidence());
                        reply.modules = vec![Module {
                            package_import: None,
                            value_imports: None,
                            path: "renderer.ts".into(),
                            imports: vec![],
                            digest: None,
                            imported_asset: None,
                            linked_names: None,
                        }]
                        .into();
                        MethodResult::Bundle(Box::new(reply))
                    }
                    Call::Describe(_) => MethodResult::Definitions(definitions()),
                    Call::CssModules(_) => MethodResult::Empty,
                    _ => panic!("unexpected call"),
                })
            })),
        PoolMock::release_generation
            .each_call(matching!(_, _))
            .returns(()),
        PoolMock::release_context
            .each_call(matching!(_))
            .returns(()),
    ))
    .no_verify_in_drop();
    let empty = || {
        let tree = Unimock::new(
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, _| Ok(None)),
        );
        Arc::new(tree.no_verify_in_drop())
    };
    Runtime::new(
        empty(),
        empty(),
        Arc::new(Unimock::new(())),
        Arc::new(pool),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        "test".into(),
        None,
    )
}

/// A head runtime as Serve builds it: plan records, the render store, and stylesheet watching.
pub(super) fn serve_head(calls: Arc<Mutex<Vec<Call>>>) -> Runtime {
    head(calls)
        .with_serve_edit_plans()
        .with_document_store(Arc::new(Unimock::new(())))
        .with_stylesheet_watching()
}

/// The base runtime that `parent` makes over a leased base side.
pub(super) fn base(parent: &Runtime) -> Runtime {
    parent.for_base(Arc::new(Unimock::new(())), "test".into(), Some(base_side()))
}

/// The `bundle` requests that one description of `config` by `runtime` sends, as its pool records
/// them in `calls`.
pub(super) fn bundle_requests(
    runtime: &Runtime,
    calls: &Mutex<Vec<Call>>,
    config: &ResolvedConfig,
) -> Vec<BundleRequest> {
    runtime.describe(config, &[]).unwrap();
    calls
        .lock()
        .unwrap()
        .iter()
        .filter_map(|call| match call {
            Call::Bundle(request) => Some(request.clone()),
            _ => None,
        })
        .collect()
}
