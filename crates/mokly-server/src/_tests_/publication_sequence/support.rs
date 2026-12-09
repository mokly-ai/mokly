//! Prepared in-memory catalogues use the same public projector as Serve.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGeneration, RenderGenerationMock};
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::{EntryContent, VisualEntry};
use mokly_model::prop_schema::{JsonType, PropSchema, Types};
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::routes;
use unimock::{MockFn, Unimock, matching};

use crate::changes::{Accepted, ChangeToken};
use crate::changes_install::MetadataInstallation;
use crate::comparison_metadata;
use crate::comparison_store::ComparisonsMock;
use crate::comparison_support;
use crate::error::Result;
use crate::publication::{Publications, SharedPublication};
use crate::snapshot::{Projector, Snapshot, SnapshotInput};

pub(super) fn generation(count: usize, edit: usize) -> Arc<dyn RenderGeneration> {
    generation_in_scheme(count, edit, ColorScheme::Light)
}

pub(super) fn generation_with_changed_documents(
    count: usize,
    edit: usize,
) -> Arc<dyn RenderGeneration> {
    graph(count, edit, edit, None, ColorScheme::Light, None)
}

pub(super) fn generation_in_scheme(
    count: usize,
    edit: usize,
    scheme: ColorScheme,
) -> Arc<dyn RenderGeneration> {
    graph(count, edit, 0, None, scheme, None)
}

pub(super) fn graph(
    count: usize,
    edit: usize,
    document_edit: usize,
    comparison: Option<bool>,
    scheme: ColorScheme,
    variant_edit: Option<usize>,
) -> Arc<dyn RenderGeneration> {
    let (mut catalogue, _) = comparison_support::historical_inputs();
    catalogue.model.color_schemes = vec![scheme];
    let template = catalogue.model.entries[0].clone();
    catalogue.model.entries = (0..count)
        .map(|number| {
            let mut entry = template.clone();
            entry.metadata.path = format!("screen-{number}");
            entry.metadata.title = format!("Screen {number}: café 😀");
            entry.metadata.description = "A \\\"quoted\\\" value\nwith a tab\tand \\ slash".into();
            entry.metadata.source.path = format!("specs/screen-{number}.html");
            entry.content = EntryContent::Screen {
                visual: VisualEntry {
                    control_order: Vec::new(),
                    color_schemes: vec![scheme],
                    prop_schema: PropSchema {
                        types: Some(Types::Single(JsonType::Object)),
                        properties: Some(BTreeMap::new()),
                        required: Some(Vec::new()),
                        additional_properties: Some(false),
                        ..Default::default()
                    },
                    props: BTreeMap::new(),
                    controls: BTreeMap::new(),
                },
                address: None,
                use_case_paths: Vec::new(),
            };
            entry
        })
        .collect();
    if let Some(variant_edit) = variant_edit {
        let paths = ["screen-0/z-variant", "screen-0/a-variant"];
        for (index, path) in paths.into_iter().enumerate() {
            let mut variant = catalogue.model.entries[0].clone();
            variant.metadata.path = path.into();
            variant.metadata.variant_of = Some("screen-0".into());
            variant.metadata.description = if index == 0 {
                format!("Variant edit {variant_edit}")
            } else {
                "Other variant".into()
            };
            catalogue.model.entries.insert(index + 1, variant);
        }
    }
    let plans = catalogue
        .model
        .entries
        .iter()
        .enumerate()
        .flat_map(|(entry, model)| {
            [Viewport::Mobile, Viewport::Desktop].map(|viewport| {
                let route = routes::view(&model.metadata.path, viewport, scheme);
                (
                    route.clone(),
                    DocumentPlan {
                        route,
                        key: NodeKey(format!("{:064x}", document_edit * count + entry)),
                        resource_key: "resources".into(),
                        entry,
                        viewport: Some(viewport),
                        color_scheme: scheme,
                        stylesheets: Vec::new(),
                    },
                )
            })
        })
        .collect::<BTreeMap<_, _>>();
    let clauses = (
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans),
    );
    let mock = if comparison == Some(true) {
        Unimock::new((
            clauses,
            RenderGenerationMock::comparison_document
                .each_call(matching!(_))
                .answers(&|_, _| Ok(comparison_support::history())),
        ))
    } else if comparison == Some(false) {
        Unimock::new(clauses)
    } else {
        Unimock::new((
            clauses,
            RenderGenerationMock::generation_key
                .each_call(matching!())
                .returns(format!("{edit:064x}")),
        ))
    };
    Arc::new(mock)
}

pub(super) fn projector() -> Projector {
    Projector {
        deployment_id: "a".repeat(64),
        render_token: "b".repeat(64),
    }
}

pub(super) fn input(revision: u64) -> SnapshotInput {
    SnapshotInput {
        documents: Arc::new(Unimock::new(())),
        revision,
        config_path: "mokly.config.json".into(),
        base: Some("main".into()),
        assets: BTreeMap::new(),
    }
}

pub(super) fn accepted(count: usize, edit: usize, settled: bool) -> Arc<Accepted> {
    let graph = graph(count, edit, edit, Some(settled), ColorScheme::Light, None);
    let mut accepted = comparison_support::accepted(graph.clone(), graph);
    let result = &mut Arc::get_mut(&mut accepted).unwrap().result;
    let classification = result.entries[0].clone();
    let review = result.review.entries[0].clone();
    result.entries = (0..count)
        .map(|number| {
            let mut entry = classification.clone();
            entry.path = format!("screen-{number}");
            entry.documents[0].before_route = Some(format!("screen-{number}/index.mobile.html"));
            entry.documents[0].after_route = entry.documents[0].before_route.clone();
            entry
        })
        .collect();
    result.review.entries = (0..count)
        .map(|number| {
            let mut entry = review.clone();
            entry.path = format!("screen-{number}");
            for side in [entry.before.as_mut(), entry.after.as_mut()]
                .into_iter()
                .flatten()
            {
                side.path = entry.path.clone();
            }
            entry
        })
        .collect();
    result.snapshot.changed_entries = result
        .entries
        .iter()
        .map(|entry| entry.path.clone())
        .collect();
    accepted
}

/// Publish the ready Changes of `accepted` through `shared`, with the product's installation of
/// the metadata that `comparison_metadata::prepare` encodes, into a store that takes it once.
pub(super) fn ready_changes(
    shared: &SharedPublication,
    current: &Snapshot,
    accepted: &Arc<Accepted>,
) -> Result<bool> {
    let metadata = comparison_metadata::prepare(accepted, current)?;
    let store = Unimock::new(
        ComparisonsMock::install
            .some_call(matching!(_, _))
            .returns(Ok(())),
    );
    let ready = MetadataInstallation {
        store: &store,
        accepted,
        metadata: &metadata,
    };
    shared.changes(
        current,
        ChangesStatus::Ready,
        Some(&ready),
        &ChangeToken::default(),
    )
}
