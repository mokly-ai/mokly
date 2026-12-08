//! Each written view keeps its own usage when the views arrive out of order. The reads of the
//! older assembly that renders its own views run on two workers at once.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_graph::cache::Artifact;
use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_graph::workers::{ComparisonTask, RenderWorkers, ThreadWorkers};
use mokly_html::{composition::Composed, parse};
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::usage::{CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord};
use unimock::{Clause, MockFn, Unimock, matching};

use super::assembly_support::{assembler, config, prepared, request, write_view};
use crate::assembly::Assembler;
use crate::assembly_pass::{PassChanges, ViewOutput};
use crate::stage_support::{Writes, active, writer};

const VIEWS: [(&str, Viewport, ColorScheme); 4] = [
    (
        "home/desktop-dark/index.html",
        Viewport::Desktop,
        ColorScheme::Dark,
    ),
    (
        "home/desktop-light/index.html",
        Viewport::Desktop,
        ColorScheme::Light,
    ),
    (
        "home/mobile-dark/index.html",
        Viewport::Mobile,
        ColorScheme::Dark,
    ),
    (
        "home/mobile-light/index.html",
        Viewport::Mobile,
        ColorScheme::Light,
    ),
];

fn plans() -> BTreeMap<String, DocumentPlan> {
    VIEWS
        .iter()
        .map(|(route, viewport, color_scheme)| {
            let plan = DocumentPlan {
                route: (*route).into(),
                key: NodeKey("a".repeat(64)),
                resource_key: "a".repeat(64),
                entry: 0,
                viewport: Some(*viewport),
                color_scheme: *color_scheme,
                stylesheets: vec![],
            };
            ((*route).to_owned(), plan)
        })
        .collect()
}

/// The usage of each view names its route in its one instance id.
fn usage(route: &str) -> CatalogueUsage {
    CatalogueUsage::Ready {
        instances: vec![ComponentInstanceRecord {
            key: "a".repeat(64),
            id: route.into(),
            component_id: "example/components/card".into(),
            owner: ComponentInputOwner::Entry,
            slot_key: None,
            order: 0,
            props: BTreeMap::new(),
            props_key: "b".repeat(64),
            source: None,
        }],
        slots: vec![],
        ranges: vec![],
    }
}

fn artifact(route: &str) -> Arc<Artifact> {
    Arc::new(Artifact {
        bytes: vec![],
        document: Some(Composed {
            tree: parse::html(DeliveredHtml::document(&format!("<h1>{route}</h1>"))),
            usage: usage(route),
            warnings: vec![],
            resources: vec![],
            components: vec![],
            links: vec![],
        }),
        fragment: None,
        content_type: "text/html".into(),
    })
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

type Render = Arc<dyn Fn(&str) -> Arc<Artifact> + Send + Sync>;
type Schedule = Arc<dyn Fn(&dyn ComparisonTask, &mut dyn ComparisonConsumer) + Send + Sync>;

/// The catalogue of one entry with four views.
fn views() -> impl Clause {
    let mut catalogue = prepared();
    catalogue.model.color_schemes = vec![ColorScheme::Light, ColorScheme::Dark];
    (
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
    )
}

/// The closing writes: the entry details stream after the public files.
fn closing(details: Schedule) -> impl Clause {
    (
        RenderGenerationMock::resource_routes
            .next_call(matching!())
            .returns(Vec::<String>::new()),
        RenderGenerationMock::public_files
            .next_call(matching!())
            .returns(BTreeSet::<String>::new()),
        RenderGenerationMock::schedule_comparison_stream
            .next_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, task, consumer| details(task, consumer))),
    )
}

/// An assembly that reads its own views: the views stream first, then the closing writes.
fn generation(schedule: Schedule, render: Render) -> Unimock {
    let details = Arc::clone(&schedule);
    Unimock::new((
        views(),
        RenderGenerationMock::schedule_comparison_stream
            .next_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, task, consumer| schedule(task, consumer))),
        RenderGenerationMock::render
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route: &str| Ok(render(route)))),
        closing(details),
    ))
}

/// Assemble with the assembly's own view reads and return each detail view's usage.
fn assembled_usage(graph: &Unimock) -> Vec<(Viewport, ColorScheme, CatalogueUsage)> {
    let assembler: &dyn Assembler = &assembler();
    let (stage, writes) = writer(active());
    assembler
        .assemble(request(&config(), graph), stage, None)
        .unwrap();
    detail_usage(&writes.lock().unwrap())
}

/// Each detail view's usage, sorted by its axes.
fn detail_usage(writes: &Writes) -> Vec<(Viewport, ColorScheme, CatalogueUsage)> {
    let files = writes.sorted();
    let detail: EntryDetailV4 =
        serde_json::from_slice(files["mokly-viewer/entries/home.json"]).unwrap();
    let mut attached: Vec<_> = detail
        .views
        .iter()
        .map(|view| (view.viewport, view.color_scheme, view.usage.clone()))
        .collect();
    attached.sort_by_key(|(viewport, color_scheme, _)| (*viewport, *color_scheme));
    attached
}

fn expected_usage() -> Vec<(Viewport, ColorScheme, CatalogueUsage)> {
    let mut expected: Vec<_> = VIEWS
        .iter()
        .map(|(route, viewport, color_scheme)| (*viewport, *color_scheme, usage(route)))
        .collect();
    expected.sort_by_key(|(viewport, color_scheme, _)| (*viewport, *color_scheme));
    expected
}

#[test]
fn each_detail_view_keeps_its_own_usage_when_views_are_written_out_of_order() {
    let graph = Arc::new(Unimock::new((views(), closing(Arc::new(reversed)))));
    let (stage, writes) = writer(active());
    let output = ViewOutput::head_only(stage, graph.clone());
    for plan in plans().values().rev() {
        write_view(&output, plan, &artifact(&plan.route));
    }
    let assembler: &dyn Assembler = &assembler();
    assembler
        .assemble_pass(
            request(&config(), graph.as_ref()),
            output,
            PassChanges::Disabled,
        )
        .unwrap();
    assert_eq!(detail_usage(&writes.lock().unwrap()), expected_usage());
}

#[derive(Default)]
struct Events {
    log: Mutex<Vec<String>>,
    changed: Condvar,
}

/// Two real workers read views at the same time: each render waits until a
/// second render has started, or for at most 10 s, before it returns.
#[test]
fn two_workers_read_two_views_at_the_same_time() {
    let events = Arc::new(Events::default());
    let recorder = Arc::clone(&events);
    let render: Render = Arc::new(move |route| {
        let mut log = recorder.log.lock().unwrap();
        log.push(format!("start {route}"));
        recorder.changed.notify_all();
        let started = |log: &mut Vec<String>| {
            log.iter()
                .filter(|event| event.starts_with("start"))
                .count()
        };
        let (mut log, _) = recorder
            .changed
            .wait_timeout_while(log, Duration::from_secs(10), |log| started(log) < 2)
            .unwrap();
        log.push(format!("end {route}"));
        drop(log);
        artifact(route)
    });
    let workers = Arc::new(ThreadWorkers::new(2).unwrap());
    let schedule: Schedule =
        Arc::new(move |task, consumer| workers.comparison_stream(task, consumer));
    let graph = generation(schedule, render);
    assert_eq!(assembled_usage(&graph), expected_usage());
    let log = events.log.lock().unwrap();
    let second_start = log
        .iter()
        .enumerate()
        .filter(|(_, event)| event.starts_with("start"))
        .nth(1)
        .map(|(position, _)| position);
    let first_end = log.iter().position(|event| event.starts_with("end"));
    assert!(second_start < first_end, "{log:?}");
}
