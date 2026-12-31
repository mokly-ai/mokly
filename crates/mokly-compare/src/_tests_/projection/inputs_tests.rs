//! Caller input changes skip the base usage read of a view whose sides have one document.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_graph::types::{RenderGeneration, RenderGenerationMock};
use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::public_detail::{DetailView, InputChange};
use mokly_model::review::ReviewState;
use mokly_model::usage::{CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord};
use mokly_model::wire_props::{ComponentWireValue, StringTag};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::comparison_types::{ComparisonResult, DocumentComparison};
use crate::projection_workspace;

use super::support::{classified, details, entry, result};

const MOBILE: &str = "home/index.mobile.html";
const DESKTOP: &str = "home/index.desktop.html";

/// One entry-owned `button` instance whose caller passes `label`.
fn usage(label: &str) -> CatalogueUsage {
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

/// One paired `home` view at `viewport` in `state`, whose two sides have the route
/// `route`.
fn document(
    viewport: Viewport,
    route: &str,
    state: ReviewState,
    same_document: bool,
) -> DocumentComparison {
    let mut document = classified("home", EntryKind::Screen, state)
        .documents
        .remove(0);
    document.key.viewport = Some(viewport);
    document.before_route = Some(route.into());
    document.after_route = Some(route.into());
    document.same_document = same_document;
    document
}

/// The settled head view of `home` at `viewport`, whose caller passes `label`.
fn view(viewport: Viewport, label: &str) -> DetailView {
    DetailView {
        viewport,
        color_scheme: ColorScheme::Light,
        document_key: "d".repeat(64),
        usage: usage(label),
        state: None,
        ignored_ids: None,
        resource_evidence: None,
        same_document: None,
        live: None,
    }
}

/// `home`, in `state`, passes one caller input to `button` in each of `documents`.
/// The base side mocks no usage read, so a base usage read fails the test.
fn comparison(state: ReviewState, documents: Vec<DocumentComparison>) -> ComparisonResult {
    let mut button = entry("button", EntryKind::Component, None);
    button.metadata.title = "Button".into();
    let entries = vec![button, entry("home", EntryKind::Screen, None)];
    let mut home = classified("home", EntryKind::Screen, state);
    home.documents = documents;
    result(entries.clone(), entries, vec![home])
}

/// A base side that answers one usage read of the desktop route with the usage of
/// `label`, and allows no other usage read.
fn reading_desktop(catalogue: PreparedCatalogue, label: &str) -> Arc<dyn RenderGeneration> {
    Arc::new(Unimock::new((
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue),
        RenderGenerationMock::comparison_usage
            .some_call(matching!((route) if *route == DESKTOP))
            .returns(Ok(Some(usage(label))))
            .once(),
    )))
}

#[test]
fn a_same_document_view_reads_no_base_usage_and_gives_no_input_change() {
    let result = comparison(
        ReviewState::Unchanged,
        vec![document(
            Viewport::Desktop,
            DESKTOP,
            ReviewState::Unchanged,
            true,
        )],
    );
    let mut current = details(&result.after.catalogue().model);
    current.get_mut("home").unwrap().views = vec![view(Viewport::Desktop, "same")];

    projection_workspace::apply(&mut current, &result).unwrap();

    assert_eq!(
        current["home"].workspace.as_ref().unwrap().input_changes,
        Vec::<InputChange>::new()
    );
}

/// The desktop view is materially unchanged, but its documents differ: its caller
/// passes a new `label`. The mobile view before it has the same document but a
/// changed state, as after an edit of a stylesheet alone, and the base side allows
/// no read of it.
#[test]
fn a_changed_caller_prop_keeps_its_input_change_beside_a_same_document_view() {
    let mut result = comparison(
        ReviewState::Changed,
        vec![
            document(Viewport::Mobile, MOBILE, ReviewState::Changed, true),
            document(Viewport::Desktop, DESKTOP, ReviewState::Unchanged, false),
        ],
    );
    result.before = reading_desktop(result.before.catalogue().clone(), "before");
    let mut current = details(&result.after.catalogue().model);
    current.get_mut("home").unwrap().views = vec![
        view(Viewport::Mobile, "same"),
        view(Viewport::Desktop, "after"),
    ];

    projection_workspace::apply(&mut current, &result).unwrap();

    assert_eq!(
        current["home"].workspace.as_ref().unwrap().input_changes,
        serde_json::from_value::<Vec<InputChange>>(json!([{
            "instanceId": "i", "title": "Button", "viewport": "desktop",
            "colorScheme": "light",
            "before": {"label": ["string", "before"]},
            "after": {"label": ["string", "after"]}
        }]))
        .unwrap()
    );
}
