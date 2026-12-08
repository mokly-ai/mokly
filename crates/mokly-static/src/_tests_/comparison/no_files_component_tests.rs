//! Keep the before generation for one component flag of the index alone, with no
//! removed entry, no detail flag, and no screen.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::projection_index;
use mokly_graph::types::RenderGenerationMock;
use mokly_model::axes::Viewport;
use mokly_model::catalogue::EntryContent;
use mokly_model::projection;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::{ChangeKind, ComparisonSelection};
use mokly_model::review_affected::ReviewSide;
use unimock::{MockFn, Unimock, matching};

use crate::comparison_files::generated_snapshot_path;
use crate::comparison_output;
use crate::comparison_pass_files::BeforeFiles;
use crate::stage_support::writer_for_pass;

use super::marker_support::{rendered_artifact, rendered_bytes, route, visual};
use super::no_files_generation::DESKTOP;
use super::support::{catalogue, comparison, plans};

const COMPONENT: &str = "button";
const BEFORE_BUTTON: &str = "<button>Old label</button>";

#[test]
fn an_eligible_component_record_keeps_the_before_generation_without_ready_views() {
    let result = component_comparison();
    let mut index = current_index(&result);
    let component = index.components[0].fields_mut();
    assert_eq!(
        component
            .visual
            .views
            .iter()
            .map(|view| &view.comparison)
            .collect::<Vec<_>>(),
        [&ComparisonSelection::Unavailable]
    );
    component.comparison = ComparisonSelection::Ready {
        kind: ChangeKind::Changed,
        eligible: true,
    };
    assert_generation_keeps_the_before_document(&result, index);
}

#[test]
fn an_eligible_desktop_component_view_keeps_the_before_generation_without_a_record_flag() {
    let result = component_comparison();
    let mut index = current_index(&result);
    let component = index.components[0].fields_mut();
    component.comparison = ComparisonSelection::Ready {
        kind: ChangeKind::Unmodified,
        eligible: false,
    };
    let desktop = component
        .visual
        .views
        .iter_mut()
        .find(|view| view.viewport == Viewport::Desktop)
        .unwrap();
    desktop.comparison = ComparisonSelection::Ready {
        kind: ChangeKind::Changed,
        eligible: true,
    };
    assert_generation_keeps_the_before_document(&result, index);
}

/// A comparison whose base and head hold one component with one Desktop view. It
/// classifies no entry and removes none, so only the index can keep its generation.
fn component_comparison() -> ComparisonResult {
    let mut result = comparison(
        Arc::new(component_generation(ReviewSide::Before)),
        Arc::new(component_generation(ReviewSide::After)),
    );
    result.entries.clear();
    result.snapshot.changed_entries.clear();
    result.snapshot.removed_entries.clear();
    result
}

/// Mock the catalogue and the Desktop plan of the component on one side. The before
/// side also lists no resource and no public file.
fn component_generation(side: ReviewSide) -> Unimock {
    let mut prepared = catalogue(COMPONENT);
    prepared.model.entries[0].content = EntryContent::Component {
        visual: visual(),
        element: None,
        slots: vec![],
        supplied_slots: vec![],
        from_stories: false,
        story: None,
    };
    let (_, mut plan) = plans(COMPONENT, 0).pop_first().unwrap();
    plan.route = route(COMPONENT, DESKTOP);
    plan.viewport = DESKTOP;
    let generation = (
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(prepared),
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(BTreeMap::from([(plan.route.clone(), plan)])),
    );
    if side == ReviewSide::After {
        return Unimock::new(generation);
    }
    Unimock::new((
        generation,
        RenderGenerationMock::resource_routes
            .each_call(matching!())
            .returns(Vec::<String>::new()),
        RenderGenerationMock::public_files
            .each_call(matching!())
            .returns(BTreeSet::<String>::new()),
    ))
}

/// The head index of a ready build before the comparison sets its states, so that
/// the component record and its view hold `Unavailable`.
fn current_index(result: &ComparisonResult) -> CatalogueReadModel {
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let keys = projection_index::keys(result.after.as_ref());
    projection::index(&result.after.catalogue().model, &keys, &publication)
}

/// Stage the changed before document of the component's Desktop view, append the
/// generation with `index` and no current detail, and check that the generation
/// holds exactly that document.
fn assert_generation_keeps_the_before_document(
    result: &ComparisonResult,
    mut index: CatalogueReadModel,
) {
    let (mut stage, writes) = writer_for_pass();
    let desktop = route(COMPONENT, DESKTOP);
    let mut before = BeforeFiles::new(&stage, result.before.clone()).unwrap();
    before
        .write(&desktop, &rendered_artifact(BEFORE_BUTTON), false)
        .unwrap();
    comparison_output::Output {
        index: &mut index,
        current_details: &mut BTreeMap::new(),
        stage: &mut stage,
        stub: b"shell",
        config_path: "mokly.config.json",
        viewer: &[],
    }
    .append(result, before)
    .unwrap();
    let root = index.comparison_url.0.unwrap();
    let writes = writes.lock().unwrap();
    let generation: BTreeMap<_, _> = writes
        .sorted()
        .into_iter()
        .filter_map(|(path, bytes)| {
            let path = path.strip_prefix(root.as_str())?;
            Some((path.to_owned(), String::from_utf8_lossy(bytes).into_owned()))
        })
        .collect();
    assert_eq!(
        generation,
        BTreeMap::from([(
            generated_snapshot_path(&desktop),
            String::from_utf8(rendered_bytes(BEFORE_BUTTON)).unwrap()
        )])
    );
}
