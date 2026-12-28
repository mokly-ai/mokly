//! Affected evidence records whether each visual view supplied ready usage.

use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::review_affected::ReviewSide;

use crate::comparison_address::address;
use crate::comparison_types::ViewKey;
use crate::comparison_views::{InstanceLink, UsageView};
use crate::projection_tests::support::{entry, result};

use super::collect;

#[test]
fn evidence_is_complete_only_when_each_screen_and_component_view_has_ready_usage() {
    let entries = vec![
        entry("checkout", EntryKind::Screen, None),
        entry("button", EntryKind::Component, None),
        entry("guide", EntryKind::Page, None),
    ];
    let result = result(entries.clone(), entries, vec![]);
    let model = &result.before.catalogue().model;
    let button = || {
        Some(vec![InstanceLink {
            key: "button-1".into(),
            component_id: "button".into(),
            parent: None,
        }])
    };
    let view = |index: usize, viewport, instances| UsageView {
        side: ReviewSide::Before,
        entry: Arc::new(address(&model.entries[index])),
        component: index == 1,
        key: ViewKey {
            viewport,
            color_scheme: ColorScheme::Light,
        },
        instances,
    };
    let desktop = Some(Viewport::Desktop);
    for (name, views, consumers, complete) in [
        ("ready", vec![view(0, desktop, button())], 1, true),
        ("screen", vec![view(0, desktop, None)], 0, false),
        (
            "component",
            vec![view(0, desktop, button()), view(1, desktop, None)],
            1,
            false,
        ),
        (
            "page",
            vec![view(0, desktop, button()), view(2, None, None)],
            1,
            true,
        ),
    ] {
        let collected = collect(
            &views,
            &BTreeSet::from(["button".to_owned()]),
            &result.pairing,
            model,
            &result.after.catalogue().model,
        );
        assert_eq!(
            (collected.consumers.len(), collected.complete),
            (consumers, complete),
            "{name}"
        );
    }
}
