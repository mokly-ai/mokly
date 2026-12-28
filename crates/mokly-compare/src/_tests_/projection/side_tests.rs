//! Each file takes the facts of its own entry and side.

use std::sync::Arc;

use mokly_model::axes::EntryKind;
use mokly_model::projection;
use mokly_model::public_detail::Workspace;
use mokly_model::public_metadata::{CatalogueChanges, ChangeKind, ComparisonSelection};
use mokly_model::review::{EntryChangeReason, ReviewState};
use mokly_model::review_affected::{AffectedConsumer, ConsumerKind, ReviewSide};

use crate::comparison_types::ComparisonResult;
use crate::move_types::{EntryPair, MovePair, Pairing};
use crate::{projection_detail, projection_index, projection_removed, projection_workspace};

use super::historical_support::historical;
use super::support::{classified, details, entry, keys, paired_result};
use super::workspace_tests::effect;

fn pair(before: Option<usize>, after: Option<usize>, moved: bool) -> EntryPair {
    EntryPair {
        before,
        after,
        moved,
    }
}

/// `checkout` used `changed`, whose base path was `previous`.
fn checkout_use(changed: &str, previous: &str) -> AffectedConsumer {
    let mut effect = effect("checkout", ConsumerKind::Screen);
    effect.changed_component_id = changed.into();
    effect.evidence[0].via[0].component_id = Arc::from(previous);
    effect
}

fn removed_workspace(result: &ComparisonResult, path: &str) -> Workspace {
    let mut details = historical(result);
    details.retain(|_, detail| detail.entry.snapshot_id.is_some());
    projection_removed::workspaces(&mut details);
    projection_workspace::apply(&mut details, result).unwrap();
    details.remove(path).unwrap().workspace.unwrap()
}

fn consumers(workspace: &Workspace) -> Vec<&str> {
    workspace
        .affected
        .iter()
        .flatten()
        .map(|row| row.entry_path.as_str())
        .collect()
}

#[test]
fn a_removed_variant_shows_the_consumers_of_its_moved_or_renamed_parent() {
    for (current, moved) in [("new-card", true), ("Card", false)] {
        let mut result = paired_result(
            vec![
                entry("card", EntryKind::Component, None),
                entry("card/two", EntryKind::Component, Some("card")),
                entry("checkout", EntryKind::Screen, None),
            ],
            vec![
                entry(current, EntryKind::Component, None),
                entry("checkout", EntryKind::Screen, None),
            ],
            vec![
                classified(current, EntryKind::Component, ReviewState::Changed),
                classified("checkout", EntryKind::Screen, ReviewState::Changed),
                classified("card/two", EntryKind::Component, ReviewState::Removed),
            ],
            Pairing {
                entries: vec![
                    pair(Some(0), Some(0), moved),
                    pair(Some(2), Some(1), false),
                    pair(Some(1), None, false),
                ],
                moves: moved
                    .then(|| MovePair {
                        kind: EntryKind::Component,
                        path: current.into(),
                        previous_path: "card".into(),
                    })
                    .into_iter()
                    .collect(),
                diagnostics: vec![],
            },
        );
        result.review.affected.push(checkout_use(current, "card"));

        let workspace = removed_workspace(&result, "card/two");
        assert_eq!(consumers(&workspace), ["checkout"], "{current}");
    }
}

#[test]
fn a_removed_variant_and_the_screen_at_its_path_keep_their_own_facts() {
    for removed_last in [false, true] {
        let mut sides = vec![
            (
                classified("button/legacy", EntryKind::Component, ReviewState::Removed),
                pair(Some(1), None, false),
            ),
            (
                classified("button/legacy", EntryKind::Screen, ReviewState::Added),
                pair(None, Some(1), false),
            ),
        ];
        if removed_last {
            sides.reverse();
        }
        let (mut entries, mut pairs) = (
            vec![
                classified("button", EntryKind::Component, ReviewState::Changed),
                classified("checkout", EntryKind::Screen, ReviewState::Changed),
            ],
            vec![pair(Some(0), Some(0), false), pair(Some(2), Some(2), false)],
        );
        for (entry, pair) in sides {
            entries.push(entry);
            pairs.push(pair);
        }
        let mut result = paired_result(
            vec![
                entry("button", EntryKind::Component, None),
                entry("button/legacy", EntryKind::Component, Some("button")),
                entry("checkout", EntryKind::Screen, None),
            ],
            vec![
                entry("button", EntryKind::Component, None),
                entry("button/legacy", EntryKind::Screen, None),
                entry("checkout", EntryKind::Screen, None),
            ],
            entries,
            Pairing {
                entries: pairs,
                ..Default::default()
            },
        );
        result.review.affected.extend([
            checkout_use("button", "button"),
            effect("button/legacy", ConsumerKind::Component),
            checkout_use("button/legacy", "button/legacy"),
        ]);

        let removed = removed_workspace(&result, "button/legacy");
        assert_eq!(consumers(&removed), ["checkout", "button/legacy"]);
        assert!(removed.comparison_eligible, "{removed_last}");
        assert_eq!(removed.related_components.len(), 1, "{removed_last}");

        let mut current = details(&result.after.catalogue().model);
        projection_workspace::apply(&mut current, &result).unwrap();
        let screen = current["button/legacy"].workspace.as_ref().unwrap();
        assert!(!screen.comparison_eligible, "{removed_last}");
        assert!(screen.related_components.is_empty(), "{removed_last}");
        assert_eq!(consumers(screen), [""; 0], "{removed_last}");
    }
}

#[test]
fn a_removed_variant_without_an_eligible_parent_takes_no_rows_of_the_component_at_that_path() {
    for (kind, new_parent) in [
        (EntryKind::Screen, None),
        (EntryKind::Component, Some("deck")),
    ] {
        let mut result = paired_result(
            vec![
                entry("card", kind, None),
                entry("card/legacy", kind, Some("card")),
                entry("checkout", EntryKind::Screen, None),
                entry("deck", EntryKind::Component, None),
            ],
            vec![
                entry("card", EntryKind::Component, new_parent),
                entry("checkout", EntryKind::Screen, None),
                entry("deck", EntryKind::Component, None),
            ],
            vec![
                classified("card", EntryKind::Component, ReviewState::Added),
                classified("checkout", EntryKind::Screen, ReviewState::Changed),
                classified("card/legacy", kind, ReviewState::Removed),
                classified("deck", EntryKind::Component, ReviewState::Unchanged),
            ],
            Pairing {
                entries: vec![
                    pair(None, Some(0), false),
                    pair(Some(2), Some(1), false),
                    pair(Some(1), None, false),
                    pair(Some(3), Some(2), false),
                ],
                ..Default::default()
            },
        );
        result.review.affected.push(checkout_use("card", "card"));

        let removed = removed_workspace(&result, "card/legacy");
        assert_eq!(consumers(&removed), [""; 0], "{kind:?}");
    }
}

#[test]
fn a_removed_and_an_added_screen_at_one_path_keep_their_own_index_and_detail_facts() {
    for removed_last in [false, true] {
        let mut removed = classified("checkout", EntryKind::Screen, ReviewState::Removed);
        removed.reasons = vec![EntryChangeReason::Removed];
        let mut added = classified("checkout", EntryKind::Screen, ReviewState::Added);
        added.reasons = vec![EntryChangeReason::Added];
        let mut entries = vec![removed, added];
        let mut pairs = vec![pair(Some(0), None, false), pair(None, Some(0), false)];
        if removed_last {
            entries.reverse();
            pairs.reverse();
        }
        let screen = entry("checkout", EntryKind::Screen, None);
        let result = paired_result(
            vec![screen.clone()],
            vec![screen],
            entries,
            Pairing {
                entries: pairs,
                ..Default::default()
            },
        );
        for (side, kind, state, reason) in [
            (
                ReviewSide::After,
                ChangeKind::Added,
                ReviewState::Added,
                EntryChangeReason::Added,
            ),
            (
                ReviewSide::Before,
                ChangeKind::Removed,
                ReviewState::Removed,
                EntryChangeReason::Removed,
            ),
        ] {
            let generation = match side {
                ReviewSide::After => &result.after,
                ReviewSide::Before => &result.before,
            };
            let catalogue = &generation.catalogue().model;
            let publication = projection_index::publication("mokly.config.json".into(), "base");
            let own = result.entries.iter().find(|entry| entry.state == state);
            let keys = keys(own.unwrap(), side);
            let mut index = projection::index(catalogue, &keys, &publication);
            let mut details = projection::pending_details(catalogue, &index, &keys);
            let detail = details.get_mut("checkout").unwrap();
            detail.entry.snapshot_id = (side == ReviewSide::Before)
                .then(|| result.snapshot.removed_entries[0].snapshot_id.clone());
            projection_index::apply_side(&mut index, &result, side);
            let record = index.screens[0].fields();
            assert_eq!(
                record.entry.changes,
                CatalogueChanges::Ready {
                    kind,
                    included: true
                },
                "{removed_last}"
            );
            assert!(
                record.visual.views.iter().any(|view| matches!(
                    view.comparison,
                    ComparisonSelection::Ready { kind: shown, .. } if shown == kind
                )),
                "{removed_last}"
            );
            projection_detail::apply_evidence(&mut details, &result);
            let detail = &details["checkout"];
            assert_eq!(detail.reasons, Some(vec![reason]), "{removed_last}");
            assert!(
                detail.views.iter().any(|view| view.state == Some(state)),
                "{removed_last}"
            );
        }
    }
}
