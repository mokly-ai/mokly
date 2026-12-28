//! Entry aggregation does not redefine current identity or saved view states.

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::catalogue::EntryContent;
use mokly_model::projection;
use mokly_model::public_metadata::{
    CatalogueChanges, ChangeKind, ChangesStatus, ComparisonSelection,
};
use mokly_model::public_records::RemovedCatalogueRecord;
use mokly_model::review::{EntryChangeReason, ReviewState};
use mokly_model::review_affected::ReviewSide;

use crate::projection_context::Context;
use crate::{projection_index, projection_workspace};

use super::support::{classified, details, document, entry, keys, result};

#[test]
fn surviving_added_and_removed_view_aggregates_project_as_changed_for_all_kinds() {
    for kind in [EntryKind::Screen, EntryKind::Component, EntryKind::Document] {
        for state in [ReviewState::Added, ReviewState::Removed] {
            let light = entry("entry", kind, None);
            let mut both = light.clone();
            let (schemes, viewports): (_, &[_]) = match &mut both.content {
                EntryContent::Screen { visual, .. } | EntryContent::Component { visual, .. } => (
                    &mut visual.color_schemes,
                    &[Some(Viewport::Mobile), Some(Viewport::Desktop)],
                ),
                EntryContent::Document { color_schemes, .. } => (color_schemes, &[None]),
                _ => unreachable!(),
            };
            schemes.push(ColorScheme::Dark);
            let (before, after) = if state == ReviewState::Added {
                (light, both)
            } else {
                (both, light)
            };
            let mut change = classified("entry", kind, state);
            change.documents = viewports
                .iter()
                .flat_map(|&viewport| {
                    [
                        document(
                            "entry",
                            viewport,
                            ColorScheme::Light,
                            ReviewState::Unchanged,
                        ),
                        document("entry", viewport, ColorScheme::Dark, state),
                    ]
                })
                .collect();
            let result = result(vec![before], vec![after], vec![change]);
            let model = &result.after.catalogue().model;
            let publication = projection_index::publication("mokly.config.json".into(), "base");
            let mut index = projection::index(
                model,
                &keys(&result.entries[0], ReviewSide::After),
                &publication,
            );
            projection_index::apply(&mut index, &result);
            let mut details = details(model);
            projection_workspace::apply(&mut details, &result).unwrap();
            if kind == EntryKind::Component {
                assert_eq!(
                    index.components[0].fields().comparison,
                    ComparisonSelection::Ready {
                        kind: ChangeKind::Changed,
                        eligible: false,
                    },
                    "{state:?} Dark scheme"
                );
                assert_eq!(
                    details["entry"]
                        .workspace
                        .as_ref()
                        .map(|workspace| workspace.comparison_eligible),
                    Some(false),
                    "{state:?} Dark scheme"
                );
            }
            let visual = match kind {
                EntryKind::Screen => Some(&index.screens[0].fields().visual),
                EntryKind::Component => Some(&index.components[0].fields().visual),
                _ => None,
            };
            if let Some(visual) = visual {
                let expected = if state == ReviewState::Added {
                    vec![
                        ChangeKind::Unmodified,
                        ChangeKind::Added,
                        ChangeKind::Unmodified,
                        ChangeKind::Added,
                    ]
                } else {
                    vec![ChangeKind::Unmodified, ChangeKind::Unmodified]
                };
                assert_eq!(
                    visual
                        .views
                        .iter()
                        .map(|view| view.comparison.clone())
                        .collect::<Vec<_>>(),
                    expected
                        .into_iter()
                        .map(|kind| ComparisonSelection::Ready {
                            kind,
                            eligible: false
                        })
                        .collect::<Vec<_>>(),
                    "{kind:?} with {state:?} Dark scheme"
                );
            }
            let records = projection_index::records(index);
            let changes = match &records["entry"] {
                RemovedCatalogueRecord::Screen(entry) => &entry.fields.entry.changes,
                RemovedCatalogueRecord::Component(entry) => &entry.fields.entry.changes,
                RemovedCatalogueRecord::Document(entry) => &entry.entry.changes,
                _ => unreachable!(),
            };
            assert!(matches!(
                changes,
                CatalogueChanges::Ready {
                    kind: ChangeKind::Changed,
                    included: true
                }
            ));
        }
    }
}

#[test]
fn reasons_promote_unchanged_and_ignored_but_new_and_removed_entries_keep_their_state() {
    for state in [ReviewState::Unchanged, ReviewState::IgnoredOnly] {
        let input = entry("entry", EntryKind::Screen, None);
        let mut classified = classified("entry", EntryKind::Screen, state);
        classified.reasons.push(EntryChangeReason::Implementation);
        let result = result(vec![input.clone()], vec![input], vec![classified]);
        let context = Context::new(&result);
        assert_eq!(
            context.kind(ReviewSide::After, &result.entries[0]),
            ChangeKind::Changed
        );
        assert!(!context.eligible(ReviewSide::After, &result.entries[0]));
    }
    for removed in [false, true] {
        let input = entry("entry", EntryKind::Screen, None);
        let result = result(
            if removed { vec![input.clone()] } else { vec![] },
            if removed { vec![] } else { vec![input] },
            vec![classified(
                "entry",
                EntryKind::Screen,
                if removed {
                    ReviewState::Removed
                } else {
                    ReviewState::Added
                },
            )],
        );
        let context = Context::new(&result);
        let side = if removed {
            ReviewSide::Before
        } else {
            ReviewSide::After
        };
        assert_eq!(
            context.kind(side, &result.entries[0]),
            if removed {
                ChangeKind::Removed
            } else {
                ChangeKind::Added
            }
        );
        assert!(!context.eligible(side, &result.entries[0]));
    }
}

#[test]
fn component_metadata_reasons_preserve_the_own_view_aggregate_in_comparison_selection() {
    for state in [ReviewState::Unchanged, ReviewState::IgnoredOnly] {
        let input = entry("entry", EntryKind::Component, None);
        let mut change = classified("entry", EntryKind::Component, state);
        change.reasons.push(EntryChangeReason::Metadata);
        let result = result(vec![input.clone()], vec![input], vec![change]);
        let publication = projection_index::publication("mokly.config.json".into(), "base");
        let mut index = projection::index(&result.after.catalogue().model, &[], &publication);
        projection_index::apply(&mut index, &result);
        assert!(matches!(
            index.components[0].fields().entry.changes,
            CatalogueChanges::Ready {
                kind: ChangeKind::Changed,
                ..
            }
        ));
        assert!(matches!(
            index.components[0].fields().comparison,
            ComparisonSelection::Ready {
                kind: ChangeKind::Unmodified,
                eligible: false
            }
        ));
    }
}

#[test]
fn ready_projection_sets_its_pinned_ref_and_commit_without_replacing_the_live_fence() {
    let input = entry("entry", EntryKind::Screen, None);
    let result = result(
        vec![input.clone()],
        vec![input],
        vec![classified("entry", EntryKind::Screen, ReviewState::Changed)],
    );
    let mut publication = projection_index::publication("mokly.config.json".into(), "stale");
    publication.changes_status = ChangesStatus::Unavailable;
    publication.live_generation = Some("f".repeat(64));
    let mut index = projection::index(&result.after.catalogue().model, &[], &publication);
    assert!(index.base_commit.is_none());
    projection_index::apply(&mut index, &result);
    assert_eq!(index.changes_status, ChangesStatus::Ready);
    assert_eq!(index.base.as_deref(), Some("base"));
    assert_eq!(index.base_commit, Some(result.review.base_commit.clone()));
    assert_eq!(index.live.unwrap().generation, "f".repeat(64));
    assert!(index.comparison_url.0.is_none());
}
