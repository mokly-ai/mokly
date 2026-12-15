//! Small in-memory snapshots for publication and queue tests.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_model::catalogue::CatalogueModel;
use mokly_model::diagnostic::{AuthoringKind, Context};
use mokly_model::fixture_entry_details;
use mokly_model::projection;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueNode;
use mokly_model::public_metadata::{CatalogueChanges, ComparisonSelection};
use mokly_model::readers;
use mokly_model::usage::CatalogueUsage;
use mokly_model::validation::PropValidator;

use crate::backend::Documents;
use crate::detail_encoding::{DetailEncoder, EncodedDetails};
use crate::evidence::{self, RenderRoute};
use crate::generation::Generation;
use crate::revision::RevisionLease;
use crate::snapshot::Snapshot;

pub(crate) fn snapshot(count: usize, documents: Arc<dyn Documents>) -> Arc<Snapshot> {
    let mut index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    index.revision = 1;
    let template = index.screens[0].clone();
    let template_detail = &fixture_details()[&template.fields().entry.path];
    let original_screens = std::mem::take(&mut index.screens);
    let mut details = BTreeMap::new();
    let mut routes = Vec::new();
    let mut files = BTreeMap::new();
    for number in 0..count {
        let path = format!("screen-{number}");
        let mut screen = template.clone();
        let fields = screen.fields_mut();
        fields.entry.path = path.clone();
        fields.entry.changes = CatalogueChanges::Unavailable;
        fields.use_case_paths.clear();
        fields.visual.views[0].comparison = ComparisonSelection::Unavailable;
        fields.visual.views[1].comparison = ComparisonSelection::Unavailable;
        let view = &fields.visual.views[0];
        let mut detail = template_detail.as_ref().clone();
        detail.entry.path = path.clone();
        detail.detail_id = "d".repeat(64);
        detail.revision = Some(1);
        detail.before = None;
        detail.reasons = None;
        detail.workspace = None;
        for view in &mut detail.views {
            view.state = None;
            view.ignored_ids = None;
            view.resource_evidence = None;
            view.same_document = None;
        }
        detail.views[0].usage = CatalogueUsage::Pending;
        detail.views[1].usage = ready();
        routes.push(RenderRoute {
            route: format!("{path}/index.mobile.html"),
            path: path.clone(),
            viewport: Some(view.viewport),
            color_scheme: view.color_scheme,
        });
        index.screens.push(screen);
        details.insert(path, Arc::new(detail));
    }
    let synthetic_paths: Vec<_> = details.keys().cloned().collect();
    index.screens.extend(original_screens);
    index.tree.extend(
        synthetic_paths
            .into_iter()
            .map(|path| CatalogueNode::Entry {
                path,
                children: None,
            }),
    );
    for (path, detail) in &mut details {
        files.insert(
            format!("mokly-viewer/entries/{path}.json"),
            EncodedDetails
                .encode(std::slice::from_mut(detail), &documents)
                .unwrap(),
        );
        projection::set_detail_id(&mut index, path, &detail.detail_id);
    }
    Arc::new(Snapshot {
        changes: None,
        document_keys: BTreeMap::new(),
        generation: Arc::new(Generation {
            prop_validators: prop_validators(&details),
            model: Arc::new(empty_model()),
            view_keys: Vec::new(),
            config_path: "mokly.config.json".into(),
            changes: None,
            views: routes
                .iter()
                .map(|route| (route.route.clone(), route.clone()))
                .collect(),
            entries: details.keys().cloned().collect(),
            routes,
            documents,
            assets: BTreeMap::new(),
            stub: "shell".into(),
            render_token: "secret".into(),
        }),
        details,
        recent_details: Default::default(),
        files,
        index,
        completed: BTreeMap::new(),
        lease: Arc::new(RevisionLease::default()),
    })
}

/// The current members of the published fixture, by path.
pub(crate) fn fixture_details() -> BTreeMap<String, Arc<EntryDetail>> {
    fixture_entry_details::current()
        .into_iter()
        .map(|detail| (detail.entry.path.clone(), Arc::new(detail)))
        .collect()
}

/// A copy of a snapshot that also holds the published fixture detail of one
/// entry and its prop validator, so a render of that entry reads its props
/// and its schema from the detail.
pub(crate) fn with_fixture_detail(snapshot: &Snapshot, path: &str) -> Arc<Snapshot> {
    let mut next = snapshot.clone();
    let detail = fixture_details().remove(path).unwrap();
    let fixture = BTreeMap::from([(path.to_owned(), detail.clone())]);
    let mut generation = Generation::clone(&next.generation);
    generation.prop_validators.extend(prop_validators(&fixture));
    next.generation = Arc::new(generation);
    next.details.insert(path.to_owned(), detail);
    Arc::new(next)
}

fn prop_validators(
    details: &BTreeMap<String, Arc<EntryDetail>>,
) -> BTreeMap<String, Arc<PropValidator>> {
    let mut schemas = BTreeMap::new();
    details
        .iter()
        .filter_map(|(path, detail)| detail.prop_schema.as_ref().map(|schema| (path, schema)))
        .map(|(path, schema)| {
            let schema = serde_json::to_value(schema).unwrap();
            let validator = schemas
                .entry(schema.to_string())
                .or_insert_with(|| {
                    Arc::new(
                        PropValidator::compile(
                            &schema,
                            &Context {
                                entry: path.clone(),
                                variant: None,
                                kind: AuthoringKind::Html,
                            },
                        )
                        .unwrap(),
                    )
                })
                .clone();
            (path.clone(), validator)
        })
        .collect()
}

pub(crate) fn ready() -> CatalogueUsage {
    CatalogueUsage::Ready {
        instances: Vec::new(),
        slots: Vec::new(),
        ranges: Vec::new(),
    }
}

pub(crate) fn empty_model() -> CatalogueModel {
    CatalogueModel {
        entries: Vec::new(),
        folders: Vec::new(),
        sources: Vec::new(),
        color_schemes: Vec::new(),
    }
}

/// Published ready evidence whose routes have not yet been recorded as completed.
pub(crate) fn unrecorded_ready(count: usize, documents: Arc<dyn Documents>) -> Arc<Snapshot> {
    let initial = snapshot(count, documents);
    let updates = initial
        .routes
        .iter()
        .map(|view| (view.route.clone(), ready()))
        .collect::<Vec<_>>();
    let published = evidence::complete(&initial, &updates, &EncodedDetails)
        .unwrap()
        .unwrap();
    let mut unrecorded = (*published).clone();
    unrecorded.completed.clear();
    Arc::new(unrecorded)
}
