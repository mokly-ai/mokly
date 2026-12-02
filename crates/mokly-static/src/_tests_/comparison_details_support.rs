//! Screens that each pass one caller input to a paired component, with mocked sides.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_compare::comparison_types::{
    ComparisonResult, DocumentComparison, EntryClassification, ViewKey,
};
use mokly_compare::move_types::{EntryPair, Pairing};
use mokly_compare::projection_index;
use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGenerationMock;
use mokly_graph::workers::ComparisonTask;
use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::catalogue::{CatalogueModel, EntryContent, ModelEntry, VisualEntry};
use mokly_model::evidence::ViewEvidence;
use mokly_model::public_detail::{DetailView, EntryDetailV4};
use mokly_model::review::{ReviewResultV8, ReviewState};
use mokly_model::snapshot::CatalogueChangeSnapshotV4;
use mokly_model::usage::{CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord};
use mokly_model::wire_props::{ComponentWireValue, StringTag};
use mokly_model::{projection, projection_usage};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

/// Detail paths in path order. Each screen passes one input to `button`.
pub(super) const PATHS: [&str; 4] = ["a", "b", "button", "c"];
pub(super) const SCREENS: [&str; 3] = ["a", "b", "c"];

/// Runs the indexed tasks that the projection schedules, in the order it chooses.
pub(super) type Schedule = Arc<dyn Fn(usize, &dyn ComparisonTask) + Send + Sync>;

pub(super) fn route(path: &str) -> String {
    format!("{path}/index.desktop.html")
}

/// The base reads of one fixture, in the order the projection made them.
#[derive(Clone, Default)]
pub(super) struct Reads(pub(super) Arc<Mutex<Vec<String>>>);

impl Reads {
    pub(super) fn routes(&self) -> Vec<String> {
        self.0.lock().unwrap().clone()
    }
}

fn entry(path: &str, kind: EntryKind) -> ModelEntry {
    let visual = VisualEntry {
        control_order: Vec::new(),
        color_schemes: vec![ColorScheme::Light],
        prop_schema: serde_json::from_value(
            json!({"type":"object","additionalProperties":false,"properties":{}}),
        )
        .unwrap(),
        props: Default::default(),
        controls: BTreeMap::new(),
    };
    let title = if path == "button" { "Button" } else { path };
    ModelEntry {
        metadata: serde_json::from_value(json!({"path":path,"title":title,"description":"","tags":[],"relatedDocs":[],"isIndex":false,"source":{"path":"specs/input.html","line":1,"column":1},"rootIndex":0})).unwrap(),
        content: match kind {
            EntryKind::Component => EntryContent::Component { visual, element: None, slots: vec![], supplied_slots: vec![] },
            _ => EntryContent::Screen { visual, address: None, use_case_paths: vec![] },
        },
    }
}

fn model() -> CatalogueModel {
    CatalogueModel {
        entries: PATHS
            .iter()
            .map(|path| {
                let kind = if *path == "button" {
                    EntryKind::Component
                } else {
                    EntryKind::Screen
                };
                entry(path, kind)
            })
            .collect(),
        folders: vec![],
        sources: vec![],
        color_schemes: vec![ColorScheme::Light],
    }
}

fn catalogue() -> PreparedCatalogue {
    PreparedCatalogue {
        model: model(),
        inventory: Default::default(),
        templates: BTreeMap::new(),
        documents: BTreeMap::new(),
        slot_fragments: BTreeMap::new(),
        elements: BTreeMap::new(),
        prop_validators: Default::default(),
        javascript: Default::default(),
        dependency_directories: Default::default(),
        warnings: vec![],
    }
}

/// One entry-owned instance of `button` whose `label` is the literal value.
pub(super) fn usage(label: &str) -> CatalogueUsage {
    CatalogueUsage::Ready {
        instances: vec![ComponentInstanceRecord {
            key: "i".into(),
            id: "i".into(),
            component_id: "button".into(),
            owner: ComponentInputOwner::Entry,
            slot_key: None,
            order: 0,
            props: BTreeMap::from([(
                "label".into(),
                ComponentWireValue::String(StringTag::Value, label.into()),
            )]),
            props_key: label.into(),
            source: None,
        }],
        slots: vec![],
        ranges: vec![],
    }
}

fn classified(path: &str, kind: EntryKind) -> EntryClassification {
    EntryClassification {
        kind,
        path: path.into(),
        previous_path: None,
        state: ReviewState::Changed,
        included: true,
        reasons: vec![],
        documents: vec![DocumentComparison {
            key: ViewKey {
                viewport: Some(Viewport::Desktop),
                color_scheme: ColorScheme::Light,
            },
            before_route: Some(route(path)),
            after_route: Some(route(path)),
            state: ReviewState::Changed,
            ignored_ids: vec![],
            evidence: ViewEvidence {
                rules: vec![],
                resources: vec![],
            },
        }],
    }
}

/// A base side that allows no usage read.
pub(super) fn unread() -> Unimock {
    Unimock::new(
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue()),
    )
}

/// The base side answers each read with `{path} before`, or fails the listed routes.
pub(super) fn reading(reads: Reads, failing: &'static [&'static str]) -> Unimock {
    Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue()),
        RenderGenerationMock::comparison_usage
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route: &str| {
                reads.0.lock().unwrap().push(route.to_owned());
                if failing.contains(&route) {
                    return Err(GraphError::InputsChanged {
                        path: PathBuf::from(route),
                    });
                }
                let path = route.trim_end_matches("/index.desktop.html");
                Ok(Some(usage(&format!("{path} before"))))
            })),
    ))
}

/// The current side runs its indexed tasks through `schedule`.
fn after(schedule: Schedule) -> Unimock {
    Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue()),
        RenderGenerationMock::schedule_comparison_tasks
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, count, task| schedule(count, task))),
    ))
}

pub(super) fn result(before: Unimock, schedule: Schedule) -> ComparisonResult {
    ComparisonResult {
        resource_work: Default::default(),
        affected_lookups: 0,
        warnings: vec![],
        review: ReviewResultV8 {
            schema_version: 8,
            base_commit: "b".repeat(40),
            entries: vec![],
            affected: vec![],
            diagnostics: vec![],
        },
        snapshot: CatalogueChangeSnapshotV4 {
            schema_version: 4,
            base_ref: "base".into(),
            base_commit: "b".repeat(40),
            changed_entries: PATHS.iter().map(|path| (*path).into()).collect(),
            moved_entries: vec![],
            removed_entries: vec![],
        },
        entries: PATHS
            .iter()
            .map(|path| {
                let kind = if *path == "button" {
                    EntryKind::Component
                } else {
                    EntryKind::Screen
                };
                classified(path, kind)
            })
            .collect(),
        pairing: Pairing {
            entries: (0..PATHS.len())
                .map(|index| EntryPair {
                    before: Some(index),
                    after: Some(index),
                    moved: false,
                })
                .collect(),
            ..Default::default()
        },
        counts: Default::default(),
        before: Arc::new(before),
        after: Arc::new(after(schedule)),
    }
}

/// Current details after the page writes: each screen view's usage is `{path} after`,
/// and each detail holds the workspace that assembly computes before the projection.
pub(super) fn details() -> BTreeMap<String, EntryDetailV4> {
    let model = model();
    let state = projection_index::publication("mokly.config.json".into(), "base");
    let index = projection::index(&model, &[], &state);
    let mut details = projection::pending_details(&model, &index, &[]);
    for path in SCREENS {
        details.get_mut(path).unwrap().views = vec![DetailView {
            viewport: Viewport::Desktop,
            color_scheme: ColorScheme::Light,
            usage: usage(&format!("{path} after")),
            state: None,
            ignored_ids: None,
            resource_evidence: None,
        }];
    }
    let references = details
        .iter()
        .map(|(path, detail)| (path.clone(), detail))
        .collect();
    for (path, workspace) in projection_usage::workspaces(&references, &index) {
        details.get_mut(&path).unwrap().workspace = Some(workspace);
    }
    details
}
