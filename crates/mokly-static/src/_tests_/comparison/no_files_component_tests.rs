//! The static writer retains a generation when a projected component row can compare.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_compare::comparison_types::{DocumentComparison, EntryClassification, ViewKey};
use mokly_compare::move_types::EntryPair;
use mokly_compare::projection_workspace::WorkspaceProjection;
use mokly_compare::{projection_detail, projection_index};
use mokly_graph::types::RenderGenerationMock;
use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::catalogue::EntryContent;
use mokly_model::evidence::ViewEvidence;
use mokly_model::output::artifact::File;
use mokly_model::public_detail::Workspace;
use mokly_model::review::{ReviewEntry, ReviewEntryAddress, ReviewKind, ReviewState};
use mokly_model::usage::CatalogueUsage;
use mokly_model::{namespace, projection, projection_usage, routes};
use unimock::{MockFn, Unimock, matching};

use crate::comparison_files::generated_snapshot_path;
use crate::comparison_output;
use crate::comparison_pass_files::BeforeFiles;
use crate::stage_spill_support::writer_for_pass;

use super::marker_support::{LIGHT, rendered_artifact, rendered_bytes, visual};
use super::support::{catalogue, comparison, plans};

const COMPONENT: &str = "button";
const BEFORE_BUTTON: &str = "<button>Old label</button>";
const FACE: &str = "viewer face";

#[test]
fn a_mobile_only_component_change_writes_no_comparison_files() {
    let documents = vec![
        view(Viewport::Mobile, LIGHT, ReviewState::Changed),
        view(Viewport::Desktop, LIGHT, ReviewState::Unchanged),
    ];
    assert_eq!(
        generation_files(ReviewState::Changed, &[LIGHT], documents),
        BTreeMap::new()
    );
}

#[test]
fn an_added_component_scheme_writes_no_comparison_files() {
    let dark = ColorScheme::Dark;
    let documents = vec![
        view(Viewport::Mobile, LIGHT, ReviewState::Unchanged),
        view(Viewport::Mobile, dark, ReviewState::Added),
        view(Viewport::Desktop, LIGHT, ReviewState::Unchanged),
        view(Viewport::Desktop, dark, ReviewState::Added),
    ];
    assert_eq!(
        generation_files(ReviewState::Added, &[LIGHT, dark], documents),
        BTreeMap::new()
    );
}

#[test]
fn a_desktop_component_change_keeps_its_before_document() {
    let documents = vec![
        view(Viewport::Mobile, LIGHT, ReviewState::Unchanged),
        view(Viewport::Desktop, LIGHT, ReviewState::Changed),
    ];
    let desktop = routes::view(COMPONENT, Viewport::Desktop, LIGHT);
    let (files, workspace) = projected_generation(
        ReviewState::Changed,
        &[LIGHT],
        documents,
        CatalogueUsage::Unavailable,
    );
    assert_eq!(workspace, None);
    assert_eq!(
        files,
        BTreeMap::from([
            (
                generated_snapshot_path(&desktop),
                String::from_utf8(rendered_bytes(BEFORE_BUTTON)).unwrap()
            ),
            (
                namespace::snapshot_viewer(namespace::FONT_FACES[0]),
                FACE.into()
            ),
        ])
    );
}

fn view(viewport: Viewport, color_scheme: ColorScheme, state: ReviewState) -> DocumentComparison {
    let route = routes::view(COMPONENT, viewport, color_scheme);
    DocumentComparison {
        key: ViewKey {
            viewport: Some(viewport),
            color_scheme,
        },
        before_route: (state != ReviewState::Added).then(|| route.clone()),
        after_route: Some(route),
        state,
        ignored_ids: vec![],
        evidence: ViewEvidence {
            rules: vec![],
            resources: vec![],
        },
        same_document: state == ReviewState::Unchanged,
    }
}

/// Empty resource lists are available when the writer retains the generation.
fn component_generation(schemes: &[ColorScheme]) -> Unimock {
    let mut prepared = catalogue(COMPONENT);
    let mut component_visual = visual();
    component_visual.color_schemes = schemes.to_vec();
    prepared.model.entries[0].content = EntryContent::Component {
        visual: component_visual,
        element: None,
        slots: vec![],
        supplied_slots: vec![],
        from_stories: false,
        story: None,
    };
    let (_, template) = plans(COMPONENT, 0).pop_first().unwrap();
    let plans: BTreeMap<_, _> = [Viewport::Mobile, Viewport::Desktop]
        .into_iter()
        .flat_map(|viewport| schemes.iter().map(move |&scheme| (viewport, scheme)))
        .map(|(viewport, scheme)| {
            let mut plan = template.clone();
            plan.route = routes::view(COMPONENT, viewport, scheme);
            plan.viewport = Some(viewport);
            plan.color_scheme = scheme;
            (plan.route.clone(), plan)
        })
        .collect();
    Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(prepared),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(plans),
        RenderGenerationMock::resource_routes
            .each_call(matching!())
            .returns(Vec::<String>::new()),
        RenderGenerationMock::public_files
            .each_call(matching!())
            .returns(BTreeSet::<String>::new()),
    ))
    .no_verify_in_drop()
}

fn generation_files(
    state: ReviewState,
    current_schemes: &[ColorScheme],
    documents: Vec<DocumentComparison>,
) -> BTreeMap<String, String> {
    let (files, _) = projected_generation(
        state,
        current_schemes,
        documents,
        CatalogueUsage::Ready {
            instances: vec![],
            slots: vec![],
            ranges: vec![],
        },
    );
    files
}

fn projected_generation(
    state: ReviewState,
    current_schemes: &[ColorScheme],
    documents: Vec<DocumentComparison>,
    usage: CatalogueUsage,
) -> (BTreeMap<String, String>, Option<Workspace>) {
    let mut result = comparison(
        Arc::new(component_generation(&[LIGHT])),
        Arc::new(component_generation(current_schemes)),
    );
    result.pairing.entries = vec![EntryPair {
        before: Some(0),
        after: Some(0),
        moved: false,
    }];
    result.snapshot.changed_entries = vec![COMPONENT.into()];
    result.snapshot.removed_entries.clear();
    result.entries = vec![EntryClassification {
        kind: EntryKind::Component,
        path: COMPONENT.into(),
        previous_path: None,
        state,
        included: true,
        reasons: vec![],
        documents,
    }];
    let address = ReviewEntryAddress {
        path: COMPONENT.into(),
        title: COMPONENT.into(),
        props: None,
        supplied_slots: None,
    };
    result.review.entries = vec![ReviewEntry {
        kind: ReviewKind::Component,
        path: COMPONENT.into(),
        title: COMPONENT.into(),
        before: Some(address.clone()),
        after: Some(address),
        previous_path: None,
        state,
        included: true,
        reasons: vec![],
        views: vec![],
        variants: None,
    }];

    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let model = &result.after.catalogue().model;
    let keys = projection_index::keys(result.after.as_ref());
    let mut index = projection::index(model, &keys, &publication);
    let mut details = projection::pending_details(model, &index, &keys);
    let (mut stage, writes) = writer_for_pass();
    let artifact = rendered_artifact(BEFORE_BUTTON);
    let mut before = BeforeFiles::new(&stage, result.before.clone()).unwrap();
    for document in &result.entries[0].documents {
        if let Some(route) = &document.before_route {
            before
                .write(route, &artifact, document.same_document)
                .unwrap();
        }
    }
    let detail = details.get_mut(COMPONENT).unwrap();
    for view in &mut detail.views {
        view.usage = usage.clone();
    }
    let references = details
        .iter()
        .map(|(path, detail)| (path.clone(), detail))
        .collect();
    for (path, workspace) in projection_usage::workspaces(&references, &index) {
        details.get_mut(&path).unwrap().workspace = Some(workspace);
    }
    projection_index::apply(&mut index, &result);
    projection_detail::apply_evidence(&mut details, &result);
    WorkspaceProjection::with_before_usage(&result, &before.usage)
        .apply(&mut details)
        .unwrap();
    let workspace = details[COMPONENT].workspace.clone();
    comparison_output::Output {
        index: &mut index,
        current_details: &mut details,
        stage: &mut stage,
        stub: b"shell",
        config_path: "mokly.config.json",
        viewer: &[File {
            path: namespace::viewer(namespace::FONT_FACES[0]),
            bytes: FACE.as_bytes().into(),
        }],
    }
    .append(&result, before)
    .unwrap();

    let root = index.comparison_url.0.unwrap();
    let files = writes
        .lock()
        .unwrap()
        .sorted()
        .into_iter()
        .filter_map(|(path, bytes)| {
            let path = path.strip_prefix(&root)?;
            Some((
                path.to_owned(),
                std::str::from_utf8(bytes).unwrap().to_owned(),
            ))
        })
        .collect();
    (files, workspace)
}
