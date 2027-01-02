//! A failed PostCSS input fails again for its context, and waiting requests share a lost child.

use std::collections::BTreeSet;
use std::sync::atomic::Ordering;
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Instant;

use mokly_css::delivery_record::DeliveryRecord;
use mokly_css::error::CssError;
use mokly_css::resolver::ImportResolverMock;
use mokly_css::types::CssProcessor;
use mokly_sidecar::error::{Error, RemoteCode, RequestCode};
use mokly_sidecar::failed_lookups::{FailedLookups, PostcssRepairs};
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::postcss_failure::PostcssFailure;
use mokly_sidecar::results::{Css, Dependency, DependencyKind};
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::postcss_support::{DEADLINE, css, processor};

#[test]
fn a_failed_input_fails_again_for_its_context_without_another_request() {
    let pool = Arc::new(Unimock::new((
        PoolMock::request.next_call(matching!(_)).answers(&|_, _| {
            Err(Error::Postcss {
                source: PostcssFailure::Plugin {
                    plugin: "fixture".into(),
                    stylesheet: "a.css".into(),
                    detail: "broken".into(),
                },
                repairs: Default::default(),
            })
        }),
        PoolMock::release_context
            .each_call(matching!("context"))
            .returns(()),
    )));
    let shared = Arc::new(processor(pool, Arc::new(Unimock::new(()))));
    let processor = shared.for_root(
        "postcss.mjs",
        shared.tree.clone(),
        Arc::new(Unimock::new(())),
    );
    let first = processor
        .process("a.css", ".a {}", &Default::default())
        .unwrap_err();
    let second = processor
        .process("a.css", ".a {}", &Default::default())
        .unwrap_err();
    assert!(matches!(first, CssError::Runtime { .. }));
    assert_eq!(first.to_string(), second.to_string());
}

#[test]
fn each_root_of_a_failed_input_gets_the_files_that_can_repair_it() {
    let files = FailedLookups::from([
        ("rules/gone.txt".into(), None),
        ("postcss.mjs".into(), Some("1:1:2:3".into())),
    ]);
    let failures: [fn(FailedLookups) -> Error; 2] = [
        |files| Error::Postcss {
            source: PostcssFailure::Plugins,
            repairs: Box::new(PostcssRepairs {
                files,
                ..PostcssRepairs::default()
            }),
        },
        |lookups| Error::Remote {
            code: RemoteCode::Request(RequestCode::BundleFailed),
            message: "postcss.mjs: broken".into(),
            lookups: Some(lookups),
            changed_layouts: Default::default(),
            repository_loads: Default::default(),
        },
    ];
    for failure in failures {
        let given = files.clone();
        let pool = Arc::new(Unimock::new((
            PoolMock::request
                .next_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| Err(failure(given.clone())))),
            PoolMock::release_context
                .each_call(matching!("context"))
                .returns(()),
        )));
        let shared = Arc::new(processor(pool, Arc::new(Unimock::new(()))));
        for _ in 0..2 {
            let root = shared.for_root(
                "postcss.mjs",
                shared.tree.clone(),
                Arc::new(Unimock::new(())),
            );
            root.process("a.css", ".a {}", &Default::default())
                .unwrap_err();
            assert_eq!(root.lookups(), (BTreeSet::new(), files.clone()));
        }
    }
}

#[test]
fn an_unresolved_import_of_an_intermediate_file_stays_an_import_failure() {
    let pool = Arc::new(Unimock::new((
        PoolMock::request.next_call(matching!(_)).answers(&|_, _| {
            let MethodResult::Css(css) = css(Vec::new()) else {
                unreachable!("the fixture gives CSS");
            };
            Ok(MethodResult::Css(Css {
                dependencies: vec![Dependency {
                    source: None,
                    kind: DependencyKind::File,
                    path: "/repo/base.css".into(),
                    plugin: Some("inliner".into()),
                    glob: None,
                }],
                ..css
            }))
        }),
        PoolMock::release_context
            .each_call(matching!("context"))
            .returns(()),
    )));
    let tree = Arc::new(Unimock::new((
        SourceTreeMock::physical
            .each_call(matching!(_))
            .answers(&|_, path| Ok(Some(path.into()))),
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            }),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers(&|_, _| Ok(b"@import './gone.css';".to_vec())),
    )));
    let resolver = Arc::new(Unimock::new((
        ImportResolverMock::workspace_source
            .each_call(matching!("a.css", "./middle.css"))
            .answers(&|_, _, _| Ok(None)),
        ImportResolverMock::resolve
            .each_call(matching!("a.css", "./middle.css"))
            .answers(&|_, _, _| Ok("middle.css".into())),
        ImportResolverMock::resolve
            .each_call(matching!("middle.css", "./gone.css"))
            .answers(&|_, stylesheet, specifier| {
                Err(CssError::Import {
                    stylesheet: stylesheet.into(),
                    specifier: specifier.into(),
                })
            }),
    )));
    let delivered = DeliveryRecord {
        files: BTreeSet::from(["base.css".into()]),
        ..Default::default()
    };
    let processor = Arc::new(processor(pool, tree.clone())).for_root("postcss.mjs", tree, resolver);
    let error = processor
        .process("a.css", "@import './middle.css';", &delivered)
        .unwrap_err();
    assert!(matches!(error, CssError::Import { .. }), "{error}");
}

fn process(processor: &dyn CssProcessor, path: &str) -> mokly_css::error::Result<String> {
    processor
        .process(path, ".a {}", &Default::default())
        .map(|processed| processed.text)
}

#[test]
fn waiting_requests_receive_a_lost_child_and_a_later_request_starts_again() {
    let (calling, called) = mpsc::channel();
    let (finish, finished) = mpsc::channel::<()>();
    let finished = Mutex::new(finished);
    let requests = Arc::new(Mutex::new(Vec::new()));
    let recorded = requests.clone();
    let pool = Arc::new(Unimock::new((
        PoolMock::request
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, call| {
                let path = match &call {
                    Call::ProcessCss(params) => params.source_path.clone(),
                    _ => String::new(),
                };
                recorded.lock().unwrap().push(path.clone());
                if path == "a.css" {
                    calling.send(()).unwrap();
                    finished.lock().unwrap().recv_timeout(DEADLINE).unwrap();
                    return Err(Error::RequestTimeout {
                        call: Box::new(call),
                        deadline_ms: 60_000,
                        phase: None,
                    });
                }
                Ok(css(Vec::new()))
            })),
        PoolMock::release_context
            .each_call(matching!("context"))
            .returns(()),
    )));
    let processor = Arc::new(processor(pool, Arc::new(Unimock::new(()))));
    let root = processor.for_root(
        "postcss.mjs",
        processor.tree.clone(),
        Arc::new(Unimock::new(())),
    );
    let first = root.clone();
    let lost = thread::spawn(move || process(first.as_ref(), "a.css").unwrap_err().to_string());
    called.recv_timeout(DEADLINE).unwrap();
    let second = root.clone();
    let waiting = thread::spawn(move || process(second.as_ref(), "b.css").unwrap_err().to_string());
    let deadline = Instant::now() + DEADLINE;
    while processor.turns.tickets.load(Ordering::SeqCst) < 2 {
        assert!(
            Instant::now() < deadline,
            "the second request never took a ticket"
        );
        thread::yield_now();
    }
    finish.send(()).unwrap();
    let lost = lost.join().unwrap();
    assert!(lost.contains("exceeded 60000ms"), "{lost}");
    assert_eq!(waiting.join().unwrap(), lost);
    assert_eq!(process(root.as_ref(), "b.css").unwrap(), "a{}");
    assert_eq!(*requests.lock().unwrap(), ["a.css", "b.css"]);
}
