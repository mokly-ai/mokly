//! Assembly writes streamed documents in route order, whatever order they render in.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_graph::cache::Artifact;
use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::error::GraphError;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_graph::workers::ComparisonTask;
use mokly_html::{composition::Composed, parse};
use mokly_model::axes::ColorScheme;
use mokly_model::namespace;
use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use super::assembly_support::prepared;
use crate::assembly_views::write;
use crate::error::{Error, InternalError};
use crate::stage_support::{active, writer, writer_without_files};

const ROUTES: [&str; 4] = [
    "a/index.html",
    "b/index.html",
    "c/index.html",
    "d/index.html",
];

type Schedule = fn(&dyn ComparisonTask, &mut dyn ComparisonConsumer);

fn plans() -> BTreeMap<String, DocumentPlan> {
    ROUTES
        .iter()
        .map(|route| {
            let plan = DocumentPlan {
                route: (*route).into(),
                key: NodeKey("a".repeat(64)),
                resource_key: "a".repeat(64),
                entry: 0,
                viewport: None,
                color_scheme: ColorScheme::Light,
                stylesheets: vec![],
            };
            ((*route).to_owned(), plan)
        })
        .collect()
}

fn artifact(route: &str) -> Arc<Artifact> {
    Arc::new(Artifact {
        bytes: vec![],
        document: Some(Composed {
            tree: parse::html(DeliveredHtml::document(&format!("<h1>{route}</h1>"))),
            usage: CatalogueUsage::Ready {
                instances: vec![],
                slots: vec![],
                ranges: vec![],
            },
            warnings: vec![],
            resources: vec![],
            components: vec![],
            links: vec![],
        }),
        fragment: None,
        content_type: "text/html".into(),
    })
}

/// Only the listed routes may render. Any other render call fails the test.
fn generation(
    rendered: &[&'static str],
    failing: Option<&'static str>,
    schedule: Schedule,
) -> Unimock {
    let allowed: Vec<&'static str> = rendered.to_vec();
    let render = RenderGenerationMock::render
        .each_call(matching!(_))
        .answers_arc(Arc::new(move |_, route: &str| {
            assert!(allowed.contains(&route), "unexpected render of {route}");
            if Some(route) == failing {
                Err(GraphError::InputsChanged {
                    path: PathBuf::from(route),
                })
            } else {
                Ok(artifact(route))
            }
        }));
    Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(prepared()),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
        RenderGenerationMock::schedule_comparison_stream
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, task, consumer| schedule(task, consumer))),
        render,
    ))
}

/// Admit every index, render in reverse order, then write in order.
fn reversed(task: &dyn ComparisonTask, consumer: &mut dyn ComparisonConsumer) {
    let admitted = (0..).take_while(|index| consumer.admit(*index)).count();
    for index in (0..admitted).rev() {
        task.run(index);
    }
    for index in 0..admitted {
        if !consumer.consume(index) {
            break;
        }
    }
}

/// Two indices are in flight. A failed write stops the stream, then admitted work still runs.
fn windowed(task: &dyn ComparisonTask, consumer: &mut dyn ComparisonConsumer) {
    let admitted = (0..).take_while(|index| consumer.admit(*index)).count();
    task.run(0);
    task.run(1);
    for index in 0..admitted {
        if !consumer.consume(index) {
            for later in index + 2..admitted {
                task.run(later);
            }
            return;
        }
        if index + 2 < admitted {
            task.run(index + 2);
        }
    }
}

fn written(files: &BTreeMap<&str, &[u8]>) -> Vec<String> {
    ROUTES
        .iter()
        .filter(|route| files.contains_key(namespace::generated(route).as_str()))
        .map(|route| (*route).to_owned())
        .collect()
}

#[test]
fn writes_documents_in_route_order_when_they_render_out_of_order() {
    let graph = generation(&ROUTES, None, reversed);
    let (mut stage, writes) = writer(active());
    write(&graph, &mut BTreeMap::new(), &mut stage).unwrap();
    let writes = writes.lock().unwrap();
    let order: Vec<_> = writes.files.iter().map(|file| file.path.clone()).collect();
    let expected: Vec<_> = ROUTES
        .iter()
        .map(|route| namespace::generated(route))
        .collect();
    assert_eq!(order, expected);
    for file in &writes.files {
        let route = file.path.rsplit_once("mokly-generated/").unwrap().1;
        let text = std::str::from_utf8(&file.bytes).unwrap();
        assert!(text.contains(&format!("<h1>{route}</h1>")), "{text}");
    }
}

#[test]
fn returns_the_first_failed_render_in_route_order_and_skips_later_renders() {
    let graph = generation(&ROUTES[..3], Some("b/index.html"), windowed);
    let (mut stage, writes) = writer(active());
    let error = write(&graph, &mut BTreeMap::new(), &mut stage).unwrap_err();
    assert!(
        matches!(&error, Error::Render { source } if matches!(**source, GraphError::InputsChanged { .. })),
        "{error:?}"
    );
    assert_eq!(written(&writes.lock().unwrap().sorted()), ["a/index.html"]);
}

#[test]
fn a_cancelled_command_writes_no_document() {
    let graph = generation(&ROUTES, None, reversed);
    let cancelled = Unimock::new(
        crate::transaction::CancellationMock::requested
            .each_call(matching!())
            .returns(true),
    );
    let mut stage = writer_without_files(cancelled);
    let error = write(&graph, &mut BTreeMap::new(), &mut stage).unwrap_err();
    assert!(matches!(error, Error::Cancelled), "{error:?}");
}

#[test]
fn a_stream_that_ends_early_fails_instead_of_writing_a_partial_catalogue() {
    fn short(task: &dyn ComparisonTask, consumer: &mut dyn ComparisonConsumer) {
        for index in 0..2 {
            assert!(consumer.admit(index));
            task.run(index);
            assert!(consumer.consume(index));
        }
    }
    let graph = generation(&ROUTES[..2], None, short);
    let (mut stage, _writes) = writer(active());
    let error = write(&graph, &mut BTreeMap::new(), &mut stage).unwrap_err();
    assert!(
        matches!(&error, Error::Internal(InternalError::IncompleteDocuments)),
        "{error:?}"
    );
}
