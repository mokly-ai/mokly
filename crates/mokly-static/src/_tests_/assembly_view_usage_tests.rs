//! Each written view keeps its own usage when the renders finish out of order.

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
use mokly_model::catalogue::{EntryContent, VisualEntry};
use mokly_model::detail_read::DetailFileRead;
use mokly_model::detail_records::TableInstance;
use mokly_model::detail_usage_read::{UsageRead, ViewInstance};
use mokly_model::material;
use mokly_model::prop_schema::{JsonType, PropSchema, Types};
use mokly_model::readers;
use mokly_model::usage::{CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord};
use unimock::{MockFn, Unimock, matching};

use super::assembly_support::{assembler, config, prepared, request};
use crate::assembly::Assembler;
use crate::stage_support::{active, writer};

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

/// The usage of each view names its route in its one instance id, with the keys that a
/// reader computes from the record.
fn usage(route: &str) -> CatalogueUsage {
    CatalogueUsage::Ready {
        instances: vec![ComponentInstanceRecord {
            key: material::instance_key(&ComponentInputOwner::Entry, None, route),
            id: route.into(),
            component_id: "example/components/card".into(),
            owner: ComponentInputOwner::Entry,
            slot_key: None,
            order: 0,
            props: BTreeMap::new(),
            props_key: material::props_key(&BTreeMap::new()),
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
            repository_loads: Default::default(),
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

/// The views stream first, then the entry details stream after the public files.
fn generation(schedule: Schedule, render: Render) -> Unimock {
    let mut catalogue = prepared();
    catalogue.model.color_schemes = vec![ColorScheme::Light, ColorScheme::Dark];
    catalogue.model.entries[0].metadata.source.path = "specs/home.screen.html".into();
    catalogue.model.entries[0].content = EntryContent::Screen {
        visual: VisualEntry {
            color_schemes: catalogue.model.color_schemes.clone(),
            prop_schema: PropSchema {
                types: Some(Types::Single(JsonType::Object)),
                additional_properties: Some(false),
                ..Default::default()
            },
            props: BTreeMap::new(),
            controls: BTreeMap::new(),
            control_order: Vec::new(),
        },
        address: None,
        use_case_paths: Vec::new(),
    };
    let details = Arc::clone(&schedule);
    Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans()),
        RenderGenerationMock::schedule_comparison_stream
            .next_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, task, consumer| schedule(task, consumer))),
        RenderGenerationMock::render
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route: &str| Ok(render(route)))),
        RenderGenerationMock::resource_routes
            .next_call(matching!())
            .returns(Vec::<String>::new()),
        RenderGenerationMock::public_files
            .next_call(matching!())
            .returns(BTreeSet::<String>::new()),
        RenderGenerationMock::schedule_comparison_stream
            .next_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, task, consumer| details(task, consumer))),
    ))
}

/// Assemble and read the detail file that the build wrote.
fn assembled_detail(graph: &Unimock) -> DetailFileRead {
    let assembler: &dyn Assembler = &assembler();
    let (stage, writes) = writer(active());
    assembler
        .assemble(request(&config(), graph), stage, None)
        .unwrap();
    let writes = writes.lock().unwrap();
    let files = writes.sorted();
    readers::detail(std::str::from_utf8(files["mokly-viewer/entries/home.json"]).unwrap()).unwrap()
}

/// Each view's axes and usage in the read file, sorted by its axes.
fn assembled_usage(file: &DetailFileRead) -> Vec<(Viewport, ColorScheme, UsageRead<'_>)> {
    let entry = file.entries().next().unwrap();
    let mut attached: Vec<_> = entry
        .views()
        .map(|view| (view.viewport(), view.color_scheme(), view.usage()))
        .collect();
    attached.sort_by_key(|(viewport, color_scheme, _)| (*viewport, *color_scheme));
    attached
}

/// The table record that a reader keeps for the one instance of each view: the fields of the
/// record of `usage`, without its order.
fn expected_records() -> Vec<(Viewport, ColorScheme, TableInstance)> {
    VIEWS
        .iter()
        .map(|(route, viewport, color_scheme)| {
            let record = TableInstance {
                key: material::instance_key(&ComponentInputOwner::Entry, None, route),
                id: (*route).into(),
                component_id: "example/components/card".into(),
                owner: ComponentInputOwner::Entry,
                slot_key: None,
                props: BTreeMap::new(),
                props_key: material::props_key(&BTreeMap::new()),
            };
            (*viewport, *color_scheme, record)
        })
        .collect()
}

/// Each view's own record at order 0, sorted by the view's axes.
fn expected_usage(
    records: &[(Viewport, ColorScheme, TableInstance)],
) -> Vec<(Viewport, ColorScheme, UsageRead<'_>)> {
    let mut expected: Vec<_> = records
        .iter()
        .map(|(viewport, color_scheme, record)| {
            let usage = UsageRead::Ready {
                instances: vec![ViewInstance { record, order: 0 }],
                slots: vec![],
                ranges: vec![],
            };
            (*viewport, *color_scheme, usage)
        })
        .collect();
    expected.sort_by_key(|(viewport, color_scheme, _)| (*viewport, *color_scheme));
    expected
}

#[test]
fn each_detail_view_keeps_its_own_usage_when_renders_finish_out_of_order() {
    let graph = generation(Arc::new(reversed), Arc::new(artifact));
    let file = assembled_detail(&graph);
    let records = expected_records();
    assert_eq!(assembled_usage(&file), expected_usage(&records));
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
    let file = assembled_detail(&graph);
    let records = expected_records();
    assert_eq!(assembled_usage(&file), expected_usage(&records));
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
