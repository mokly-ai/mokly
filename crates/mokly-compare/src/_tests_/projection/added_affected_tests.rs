//! Affected links follow the destination view and its own usage.

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::catalogue::EntryContent;
use mokly_model::public_detail::{UsageRow, Workspace};
use mokly_model::review::ReviewState;
use mokly_model::review_affected::{
    AffectedConsumer, AffectedConsumerAddress, ConsumerKind, ReviewSide,
};

use crate::comparison_types::{ComparisonResult, ViewKey};
use crate::projection_context::Context;
use crate::{projection_affected, projection_workspace};

use super::affected_reference_tests::{evidence, evidence_at, rows};
use super::support::{classified, details, document, entry, result};

fn project_workspaces(result: &ComparisonResult, usage: &UsageRow) -> (Workspace, Workspace) {
    let mut current = details(&result.after.catalogue().model);
    let badge = current.get_mut("badge").unwrap();
    let workspace = badge.workspace.as_mut().unwrap();
    let mut used_by = usage.clone();
    used_by.comparison_eligible = true;
    workspace.used_by.as_mut().unwrap().push(used_by);
    projection_workspace::apply(&mut current, result).unwrap();

    let consumer = current.remove(&usage.entry_path).unwrap();
    let badge = current.remove("badge").unwrap();
    (consumer.workspace.unwrap(), badge.workspace.unwrap())
}

fn comparison_flags(result: &ComparisonResult, usage: &UsageRow) -> (bool, bool, bool) {
    let (consumer, badge) = project_workspaces(result, usage);
    (
        badge.affected.as_ref().unwrap()[0].comparison_eligible,
        consumer.comparison_eligible,
        badge.used_by.as_ref().unwrap()[0].comparison_eligible,
    )
}

fn assert_use_does_not_enable_comparison(result: &ComparisonResult, usage: &UsageRow) {
    let (consumer, badge) = project_workspaces(result, usage);
    assert_eq!(
        (
            consumer.comparison_eligible,
            badge.used_by.as_ref().unwrap()[0].comparison_eligible
        ),
        (false, false),
        "{} {:?} eligibility (detail, Used by)",
        usage.entry_path,
        usage.color_scheme
    );
    assert_eq!(
        consumer
            .related_components
            .iter()
            .map(|component| component.path.as_str())
            .collect::<Vec<_>>(),
        ["badge"]
    );
}

#[test]
fn an_added_component_consumer_does_not_request_a_comparison() {
    let badge = entry("badge", EntryKind::Component, None);
    let consumer = entry("new/status", EntryKind::Component, None);
    let mut result = result(
        vec![badge.clone()],
        vec![badge, consumer],
        vec![
            classified("badge", EntryKind::Component, ReviewState::Changed),
            classified("new/status", EntryKind::Component, ReviewState::Added),
        ],
    );
    let projected = rows(
        &mut result,
        "new/status",
        vec![evidence(ReviewSide::After, "new/status")],
    );
    assert_eq!(projected.len(), 1);
    assert!(!projected[0].comparison_eligible);
    assert_use_does_not_enable_comparison(&result, &projected[0]);
}

#[test]
fn an_added_view_is_ineligible_but_an_unchanged_view_can_compare() {
    let badge = entry("badge", EntryKind::Component, None);
    let consumer = entry("status", EntryKind::Component, None);
    let mut classification = classified("status", EntryKind::Component, ReviewState::Unchanged);
    let mut added = classification.documents[0].clone();
    added.key = ViewKey {
        viewport: Some(Viewport::Mobile),
        color_scheme: ColorScheme::Light,
    };
    added.before_route = None;
    added.state = ReviewState::Added;
    classification.documents.push(added);
    let mut result = result(
        vec![badge.clone(), consumer.clone()],
        vec![badge, consumer],
        vec![
            classified("badge", EntryKind::Component, ReviewState::Changed),
            classification,
        ],
    );
    let projected = rows(
        &mut result,
        "status",
        vec![
            evidence_at(ReviewSide::After, "status", Viewport::Mobile),
            evidence_at(ReviewSide::After, "status", Viewport::Desktop),
        ],
    );
    assert_eq!(projected.len(), 2);
    assert!(
        !projected
            .iter()
            .find(|row| row.viewport == Viewport::Mobile)
            .unwrap()
            .comparison_eligible
    );
    assert!(
        projected
            .iter()
            .find(|row| row.viewport == Viewport::Desktop)
            .unwrap()
            .comparison_eligible
    );
}

#[test]
fn nested_consumer_links_use_their_displayed_light_fallback() {
    for (state, own_viewport, eligible) in [
        (ReviewState::Added, Viewport::Desktop, false),
        (ReviewState::Unchanged, Viewport::Mobile, false),
        (ReviewState::Unchanged, Viewport::Desktop, true),
        (ReviewState::Changed, Viewport::Mobile, true),
    ] {
        let badge = entry("badge", EntryKind::Component, None);
        let inner = entry("inner", EntryKind::Component, None);
        let mut outer = entry("outer", EntryKind::Component, None);
        if let EntryContent::Component { visual, .. } = &mut outer.content {
            visual.color_schemes.push(ColorScheme::Dark);
        }
        let mut before = vec![badge.clone(), outer.clone()];
        if state != ReviewState::Added {
            before.push(inner.clone());
        }
        let mut inner_views = classified("inner", EntryKind::Component, state);
        inner_views.documents.push(document(
            "inner",
            Some(Viewport::Mobile),
            ColorScheme::Light,
            state,
        ));
        let mut outer_views = classified("outer", EntryKind::Component, ReviewState::Changed);
        outer_views.documents.push(document(
            "outer",
            Some(Viewport::Desktop),
            ColorScheme::Dark,
            ReviewState::Changed,
        ));
        let mut result = result(
            before,
            vec![badge, inner, outer],
            vec![
                classified("badge", EntryKind::Component, ReviewState::Changed),
                inner_views,
                outer_views,
            ],
        );
        let mut usage = evidence(ReviewSide::After, "outer");
        usage.context.color_scheme = ColorScheme::Dark;
        let own_use = evidence_at(ReviewSide::After, "inner", own_viewport);
        let projected = rows(&mut result, "inner", vec![usage, own_use]);
        let dark = projected
            .iter()
            .find(|row| row.color_scheme == ColorScheme::Dark)
            .unwrap();
        assert_eq!(dark.entry_path, "inner");
        assert_eq!(
            dark.comparison_eligible, eligible,
            "{state:?} Desktop view with own Light use on {own_viewport:?}"
        );
    }
}

#[test]
fn an_enclosing_component_cannot_compare_from_an_added_screens_use() {
    let badge = entry("badge", EntryKind::Component, None);
    let inner = entry("inner", EntryKind::Component, None);
    let screen = entry("new-screen", EntryKind::Screen, None);
    let mut badge_change = classified("badge", EntryKind::Component, ReviewState::Changed);
    badge_change.documents[0].state = ReviewState::Unchanged;
    badge_change.documents.push(document(
        "badge",
        Some(Viewport::Mobile),
        ColorScheme::Light,
        ReviewState::Changed,
    ));
    let mut result = result(
        vec![badge.clone(), inner.clone()],
        vec![badge, inner, screen],
        vec![
            badge_change,
            classified("inner", EntryKind::Component, ReviewState::Unchanged),
            classified("new-screen", EntryKind::Screen, ReviewState::Added),
        ],
    );
    let mut use_in_screen = evidence(ReviewSide::After, "new-screen");
    use_in_screen.context.kind = ConsumerKind::Screen;
    let projected = rows(&mut result, "inner", vec![use_in_screen]);
    assert_eq!(
        comparison_flags(&result, &projected[0]),
        (false, false, false),
        "inner Desktop eligibility (Affected, detail, Used by)"
    );
}

#[test]
fn an_added_dark_view_does_not_borrow_an_unchanged_light_view() {
    let badge = entry("badge", EntryKind::Component, None);
    let consumer = entry("status", EntryKind::Component, None);
    let mut current = consumer.clone();
    if let EntryContent::Component { visual, .. } = &mut current.content {
        visual.color_schemes.push(ColorScheme::Dark);
    }
    let mut classification = classified("status", EntryKind::Component, ReviewState::Changed);
    classification.documents[0].state = ReviewState::Unchanged;
    let mut dark = classification.documents[0].clone();
    dark.key.color_scheme = ColorScheme::Dark;
    dark.before_route = None;
    dark.state = ReviewState::Added;
    classification.documents.push(dark);
    let mut result = result(
        vec![badge.clone(), consumer],
        vec![badge, current],
        vec![
            classified("badge", EntryKind::Component, ReviewState::Changed),
            classification,
        ],
    );
    let mut usage = evidence(ReviewSide::After, "status");
    usage.context.color_scheme = ColorScheme::Dark;
    let projected = rows(&mut result, "status", vec![usage]);
    assert_eq!(projected.len(), 1);
    assert!(!projected[0].comparison_eligible);
    assert_use_does_not_enable_comparison(&result, &projected[0]);
}

#[test]
fn a_current_screens_dropped_dark_link_uses_light_eligibility() {
    let badge = entry("badge", EntryKind::Component, None);
    let home = entry("home", EntryKind::Screen, None);
    let mut before = home.clone();
    if let EntryContent::Screen { visual, .. } = &mut before.content {
        visual.color_schemes.push(ColorScheme::Dark);
    }
    let mut change = classified("home", EntryKind::Screen, ReviewState::Unchanged);
    change.state = ReviewState::Changed;
    change.documents.push(document(
        "home",
        Some(Viewport::Desktop),
        ColorScheme::Dark,
        ReviewState::Removed,
    ));
    let mut result = result(
        vec![badge.clone(), before],
        vec![badge, home],
        vec![
            classified("badge", EntryKind::Component, ReviewState::Changed),
            change,
        ],
    );

    let mut light_use = evidence(ReviewSide::After, "home");
    light_use.context.kind = ConsumerKind::Screen;
    let mut dark_use = light_use.clone();
    dark_use.side = ReviewSide::Before;
    dark_use.context.color_scheme = ColorScheme::Dark;
    for (light_use, expected) in [(Some(light_use), true), (None, false)] {
        result.review.affected = vec![AffectedConsumer {
            changed_component_id: "badge".into(),
            consumer: AffectedConsumerAddress {
                kind: ConsumerKind::Screen,
                path: "home".into(),
            },
            evidence: std::iter::once(dark_use.clone()).chain(light_use).collect(),
        }];
        let projected = projection_affected::index(&result, &Context::new(&result));
        let row = &projected.rows["badge"][0];
        assert_eq!(row.color_scheme, ColorScheme::Dark);
        assert_eq!(
            comparison_flags(&result, row),
            (expected, expected, expected),
            "dropped Dark eligibility (Affected, detail, Used by), own Light use: {expected}"
        );
    }
}
