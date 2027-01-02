//! Shared fixtures for the assembly view read tests.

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

pub(crate) const ROUTES: [&str; 4] = [
    "a/index.html",
    "b/index.html",
    "c/index.html",
    "d/index.html",
];

pub(crate) type Schedule =
    Arc<dyn Fn(&dyn ComparisonTask, &mut dyn ComparisonConsumer) + Send + Sync>;

pub(crate) fn plans() -> BTreeMap<String, DocumentPlan> {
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

pub(crate) fn artifact(route: &str) -> Arc<Artifact> {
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
            repository_loads: Default::default(),
        }),
        fragment: None,
        content_type: "text/html".into(),
    })
}

/// Only the listed routes may render. Any other render call fails the test, and
/// an empty list allows no render.
pub(crate) fn generation(
    rendered: &[&'static str],
    failing: &'static [&'static str],
    schedule: Schedule,
) -> Unimock {
    let allowed: Vec<&'static str> = rendered.to_vec();
    let render = RenderGenerationMock::render
        .each_call(matching!(_))
        .answers_arc(Arc::new(move |_, route: &str| {
            assert!(allowed.contains(&route), "unexpected render of {route}");
            if failing.contains(&route) {
                Err(GraphError::InputsChanged {
                    path: PathBuf::from(route),
                })
            } else {
                Ok(artifact(route))
            }
        }));
    let catalogue = RenderGenerationMock::catalogue
        .each_call(matching!())
        .returns(prepared());
    let plans = RenderGenerationMock::plans
        .each_call(matching!())
        .returns(plans());
    let stream = RenderGenerationMock::schedule_comparison_stream
        .each_call(matching!(_, _))
        .answers_arc(Arc::new(move |_, task, consumer| schedule(task, consumer)));
    if rendered.is_empty() {
        return Unimock::new((catalogue, plans, stream));
    }
    Unimock::new((catalogue, plans, stream, render))
}

/// Admit every index, render in reverse order, then write in order.
pub(crate) fn reversed(task: &dyn ComparisonTask, consumer: &mut dyn ComparisonConsumer) {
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

/// Admit and consume every index, but skip its task, as a cancelled scheduler does.
pub(crate) fn skipped(_: &dyn ComparisonTask, consumer: &mut dyn ComparisonConsumer) {
    let admitted = (0..).take_while(|index| consumer.admit(*index)).count();
    for index in 0..admitted {
        if !consumer.consume(index) {
            break;
        }
    }
}

/// Two indices are in flight. A failed write stops the stream, then admitted work still runs.
pub(crate) fn windowed(task: &dyn ComparisonTask, consumer: &mut dyn ComparisonConsumer) {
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

pub(crate) fn written(files: &BTreeMap<&str, &[u8]>) -> Vec<String> {
    ROUTES
        .iter()
        .filter(|route| files.contains_key(namespace::generated(route).as_str()))
        .map(|route| (*route).to_owned())
        .collect()
}
