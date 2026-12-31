//! Comparison eligibility of current and removed views and their workspaces.

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::projection;
use mokly_model::public_detail::{UsageRow, VisualKind};
use mokly_model::public_metadata::{ChangeKind, ComparisonSelection};
use mokly_model::public_records::{CatalogueVisual, RemovedCatalogueRecord};
use mokly_model::review::ReviewState;
use mokly_model::review_affected::ReviewSide;

use crate::{projection_index, projection_removed, projection_workspace};

use super::historical_support::historical;
use super::support::{classified, details, document, entry, keys, result};

const USED: &str = "badge";
const CONSUMER: &str = "consumer";
const LIGHT: ColorScheme = ColorScheme::Light;

fn view_selections<L>(visual: &CatalogueVisual<L>) -> Vec<(Viewport, ComparisonSelection)> {
    visual
        .views
        .iter()
        .map(|view| (view.viewport, view.comparison.clone()))
        .collect()
}

fn ready(kind: ChangeKind, eligible: bool) -> ComparisonSelection {
    ComparisonSelection::Ready { kind, eligible }
}

#[test]
fn current_comparison_flags_follow_the_viewports_that_the_reader_can_select() {
    for (kind, changed, expected, eligible) in [
        (
            EntryKind::Component,
            Viewport::Mobile,
            [
                ready(ChangeKind::Changed, false),
                ready(ChangeKind::Unmodified, false),
            ],
            false,
        ),
        (
            EntryKind::Component,
            Viewport::Desktop,
            [
                ready(ChangeKind::Unmodified, false),
                ready(ChangeKind::Changed, true),
            ],
            true,
        ),
        (
            EntryKind::Screen,
            Viewport::Mobile,
            [
                ready(ChangeKind::Changed, true),
                ready(ChangeKind::Unmodified, false),
            ],
            true,
        ),
    ] {
        let model = vec![
            entry(USED, EntryKind::Component, None),
            entry(CONSUMER, kind, None),
        ];
        let mut change = classified(CONSUMER, kind, ReviewState::Changed);
        change.documents = [Viewport::Mobile, Viewport::Desktop]
            .map(|viewport| {
                let state = if viewport == changed {
                    ReviewState::Changed
                } else {
                    ReviewState::Unchanged
                };
                document(CONSUMER, Some(viewport), LIGHT, state)
            })
            .to_vec();
        let mut used = classified(USED, EntryKind::Component, ReviewState::Unchanged);
        used.included = false;
        used.documents.insert(
            0,
            document(USED, Some(Viewport::Mobile), LIGHT, ReviewState::Unchanged),
        );
        let mut index_keys = keys(&change, ReviewSide::After);
        index_keys.extend(keys(&used, ReviewSide::After));
        let result = result(model.clone(), model, vec![used, change]);
        let model = &result.after.catalogue().model;
        let publication = projection_index::publication("mokly.config.json".into(), "base");
        let mut index = projection::index(model, &index_keys, &publication);
        projection_index::apply(&mut index, &result);
        let (visual, record_flag) = if kind == EntryKind::Component {
            let component = index
                .components
                .iter()
                .find(|component| component.fields().entry.path == CONSUMER)
                .unwrap()
                .fields();
            (&component.visual, Some(component.comparison.clone()))
        } else {
            (&index.screens[0].fields().visual, None)
        };

        let mut current = details(model);
        current
            .get_mut(USED)
            .unwrap()
            .workspace
            .as_mut()
            .unwrap()
            .used_by
            .as_mut()
            .unwrap()
            .push(UsageRow {
                entry_path: CONSUMER.into(),
                entry_kind: if kind == EntryKind::Component {
                    VisualKind::Component
                } else {
                    VisualKind::Screen
                },
                title: CONSUMER.into(),
                viewport: changed,
                color_scheme: LIGHT,
                instance_key: "a".repeat(64),
                direct: true,
                removed: false,
                comparison_eligible: !eligible,
                instances: 1,
                views: 1,
            });
        projection_workspace::apply(&mut current, &result).unwrap();
        assert_eq!(
            (
                view_selections(visual),
                record_flag,
                current[CONSUMER]
                    .workspace
                    .as_ref()
                    .unwrap()
                    .comparison_eligible,
                current[USED]
                    .workspace
                    .as_ref()
                    .unwrap()
                    .used_by
                    .as_ref()
                    .unwrap()[0]
                    .comparison_eligible,
            ),
            (
                [Viewport::Mobile, Viewport::Desktop]
                    .into_iter()
                    .zip(expected)
                    .collect(),
                (kind == EntryKind::Component).then(|| ready(ChangeKind::Changed, eligible)),
                eligible,
                eligible,
            ),
            "{kind:?} with only {changed:?} changed"
        );
    }
}

#[test]
fn removed_components_keep_the_record_and_desktop_view_eligible() {
    let mut change = classified(CONSUMER, EntryKind::Component, ReviewState::Removed);
    change.documents = [Viewport::Mobile, Viewport::Desktop]
        .map(|viewport| document(CONSUMER, Some(viewport), LIGHT, ReviewState::Removed))
        .to_vec();
    let keys = keys(&change, ReviewSide::Before);
    let result = result(
        vec![entry(CONSUMER, EntryKind::Component, None)],
        vec![],
        vec![change],
    );
    let model = &result.before.catalogue().model;
    let publication = projection_index::publication("mokly.config.json".into(), "base");
    let mut index = projection::index(model, &keys, &publication);
    projection_index::apply_side(&mut index, &result, ReviewSide::Before);
    let removed = projection_removed::records(&result, index);
    let RemovedCatalogueRecord::Component(component) = &removed[0].entry else {
        panic!("expected a removed component");
    };
    let mut historical = historical(&result);
    projection_removed::workspaces(&mut historical);
    projection_workspace::apply(&mut historical, &result).unwrap();
    assert_eq!(
        (
            view_selections(&component.fields.visual),
            &component.fields.comparison,
            historical[CONSUMER]
                .workspace
                .as_ref()
                .unwrap()
                .comparison_eligible,
        ),
        (
            vec![
                (Viewport::Mobile, ready(ChangeKind::Removed, false)),
                (Viewport::Desktop, ready(ChangeKind::Removed, true)),
            ],
            &ready(ChangeKind::Removed, true),
            true,
        ),
    );
}
