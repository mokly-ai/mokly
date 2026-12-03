//! Base descriptions choose how to prepare class maps from the stylesheet attempt.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread::{self, ThreadId};

use mokly_catalogue::definition_provider::DefinitionProvider;
use mokly_catalogue::discovery::{SourceFile, SourceKind};
use mokly_graph::workers::RenderWorkersMock;
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::results::{Css, Module};
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::render_environment::ClassMaps;
use crate::runtime::Runtime;

use super::bundle_plan_support::{evidence, result};
use super::bundle_preparation_support::{base_side, config, definitions};

const RENDERER_CSS: &str = "renderer.module.css";
const ENTRY_CSS: &str = "entry.module.css";
const ENTRY: &str = "entry.ts";

#[test]
fn base_postcss_class_maps_compile_in_root_order_on_the_caller() {
    let caller = thread::current().id();
    let observed = describe_base(true);
    let expected = BTreeMap::from([
        (
            RENDERER_CSS.into(),
            BTreeMap::from([("first".into(), "mokly_cc7bf444513e_first".into())]),
        ),
        (ENTRY_CSS.into(), BTreeMap::new()),
    ]);
    assert_eq!(
        observed.maps.get(),
        Some(&expected),
        "base maps in root order"
    );
    assert_eq!(
        *observed.postcss_calls.lock().unwrap(),
        [(RENDERER_CSS.into(), caller), (ENTRY_CSS.into(), caller)]
    );
    assert_eq!(observed.worker_passes.load(Ordering::Relaxed), 0);
}

#[test]
fn base_plain_css_class_maps_use_render_workers() {
    let observed = describe_base(false);
    assert_eq!(observed.worker_passes.load(Ordering::Relaxed), 1);
    assert_eq!(
        observed.maps.get(),
        Some(&BTreeMap::from([
            (RENDERER_CSS.into(), BTreeMap::new()),
            (ENTRY_CSS.into(), BTreeMap::new()),
        ]))
    );
    assert_eq!(*observed.postcss_calls.lock().unwrap(), []);
}

#[derive(Default)]
struct Description {
    maps: OnceLock<ClassMaps>,
    postcss_calls: Mutex<Vec<(String, ThreadId)>>,
    worker_passes: AtomicUsize,
}

fn describe_base(postcss: bool) -> Arc<Description> {
    let observed = Arc::new(Description::default());
    let scheduled = observed.clone();
    let workers = Unimock::new(
        RenderWorkersMock::stylesheets
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, roots, worker| {
                scheduled.worker_passes.fetch_add(1, Ordering::Relaxed);
                let mut completed = thread::scope(|scope| {
                    scope
                        .spawn(|| {
                            roots
                                .iter()
                                .rev()
                                .map(|root| worker.stylesheet(root))
                                .collect::<Vec<_>>()
                        })
                        .join()
                        .unwrap()
                });
                completed.reverse();
                completed.into_iter().collect()
            }))
            .at_least_times(0),
    )
    .no_verify_in_drop();
    let captured = observed.clone();
    let pool_calls = (
        PoolMock::request
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, call| {
                Ok(match call {
                    Call::Bundle(_) => {
                        let mut reply = result(None, evidence());
                        reply.modules = [
                            ("renderer.ts", Some(RENDERER_CSS)),
                            (ENTRY, Some(ENTRY_CSS)),
                            (RENDERER_CSS, None),
                            (ENTRY_CSS, None),
                        ]
                        .into_iter()
                        .map(|(path, stylesheet)| Module {
                            imported_asset: None,
                            package_import: None,
                            path: path.into(),
                            imports: stylesheet.into_iter().map(str::to_owned).collect(),
                            digest: None,
                        })
                        .collect::<Vec<_>>()
                        .into();
                        MethodResult::Bundle(Box::new(reply))
                    }
                    Call::ProcessCss(params) => {
                        let mut calls = captured.postcss_calls.lock().unwrap();
                        let mut text = params.text;
                        if calls.is_empty() {
                            text.push_str("\n.first { color: red }");
                        }
                        calls.push((params.source_path, thread::current().id()));
                        MethodResult::Css(Css {
                            read_evidence: Default::default(),
                            unmapped_dependency_directories: None,
                            text,
                            dependencies: vec![],
                        })
                    }
                    Call::CssModules(params) => {
                        captured.maps.set(params.class_maps).unwrap();
                        MethodResult::Empty
                    }
                    Call::Describe(_) => MethodResult::Definitions(definitions()),
                    _ => panic!("unexpected call: {call:?}"),
                })
            })),
        PoolMock::release_generation
            .some_call(matching!("generation", 1))
            .returns(()),
    );
    let pool = if postcss {
        Unimock::new((
            pool_calls,
            PoolMock::release_context
                .some_call(matching!(_))
                .returns(()),
        ))
    } else {
        Unimock::new(pool_calls)
    };
    let head = Runtime::new(
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Arc::new(pool),
        Arc::new(Unimock::new(())),
        Arc::new(workers),
        "test".into(),
        None,
    );
    let base = head.for_base(
        Arc::new(stylesheet_tree()),
        "test".into(),
        Some(base_side()),
    );
    let file = SourceFile {
        path: ENTRY.into(),
        absolute: Path::new("/repo").join(ENTRY),
        identity: ENTRY.into(),
        root_index: 0,
        kind: SourceKind::Module,
        excluded: false,
    };
    base.describe(&config(postcss), &[file]).unwrap();
    observed
}

fn stylesheet_tree() -> Unimock {
    Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok([RENDERER_CSS, ENTRY_CSS]
                    .iter()
                    .any(|name| path == Path::new("/repo").join(name))
                    .then(|| Node {
                        identity: path.into(),
                        lexical_kind: FileKind::File,
                        kind: FileKind::File,
                    }))
            }),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers(&|_, _| Ok(b"div { color: blue }".to_vec())),
    ))
}
