//! Usage grouping preserves the first link and counts distinct evidence.

use crate::axes::{ColorScheme, Viewport};
use crate::public_detail::{UsageRow, VisualKind};

use super::{UsageAccumulator, UsageConsumer, UsageOccurrence};

fn group(uses: Vec<UsageOccurrence<'_>>) -> Vec<UsageRow> {
    let mut rows = UsageAccumulator::default();
    for occurrence in uses {
        rows.add(occurrence);
    }
    rows.into_rows()
}

fn occurrence<'a>(path: &'a str, key: &'a str) -> UsageOccurrence<'a> {
    UsageOccurrence {
        consumer: UsageConsumer {
            entry_path: path,
            entry_kind: VisualKind::Screen,
            title: "Consumer",
            removed: false,
            comparison_eligible: false,
        },
        viewport: Viewport::Desktop,
        color_scheme: ColorScheme::Dark,
        instance_key: key,
        direct: false,
    }
}

#[test]
fn a_row_counts_distinct_instances_and_views_and_keeps_its_first_link() {
    let first = occurrence("receipt", "first");
    let rows = group(vec![
        first,
        UsageOccurrence {
            color_scheme: ColorScheme::Light,
            ..first
        },
        UsageOccurrence {
            instance_key: "second",
            direct: true,
            ..first
        },
    ]);
    assert_eq!(
        rows,
        vec![UsageRow {
            entry_path: "receipt".into(),
            entry_kind: VisualKind::Screen,
            title: "Consumer".into(),
            viewport: Viewport::Desktop,
            color_scheme: ColorScheme::Dark,
            instance_key: "first".into(),
            direct: true,
            removed: false,
            comparison_eligible: false,
            instances: 2,
            views: 2,
        }],
    );
}

#[test]
fn eligibility_and_removal_each_split_rows_in_first_link_order() {
    let current = occurrence("receipt", "first");
    for (removed, comparison_eligible) in [(false, true), (true, false)] {
        let distinct = UsageOccurrence {
            consumer: UsageConsumer {
                removed,
                comparison_eligible,
                ..current.consumer
            },
            ..current
        };
        assert_eq!(
            group(vec![distinct, current])
                .into_iter()
                .map(|row| (
                    row.removed,
                    row.comparison_eligible,
                    row.instances,
                    row.views
                ))
                .collect::<Vec<_>>(),
            [(removed, comparison_eligible, 1, 1), (false, false, 1, 1)],
        );
    }
}

#[test]
fn row_order_follows_the_first_use_of_each_group() {
    let first = occurrence("status", "one");
    let second = occurrence("receipt", "two");
    let rows = group(vec![
        first,
        second,
        UsageOccurrence {
            viewport: Viewport::Mobile,
            ..first
        },
        UsageOccurrence {
            consumer: UsageConsumer {
                title: "Other title",
                ..second.consumer
            },
            ..second
        },
        UsageOccurrence {
            consumer: UsageConsumer {
                entry_kind: VisualKind::Component,
                ..second.consumer
            },
            ..second
        },
    ]);
    assert_eq!(
        rows.iter()
            .map(|row| (
                row.entry_path.as_str(),
                row.entry_kind,
                row.title.as_str(),
                row.views
            ))
            .collect::<Vec<_>>(),
        [
            ("status", VisualKind::Screen, "Consumer", 2),
            ("receipt", VisualKind::Screen, "Consumer", 1),
            ("receipt", VisualKind::Screen, "Other title", 1),
            ("receipt", VisualKind::Component, "Consumer", 1),
        ],
    );
}

#[test]
fn a_current_row_links_its_first_instance_that_every_viewport_holds() {
    let mobile_only = UsageOccurrence {
        viewport: Viewport::Mobile,
        ..occurrence("receipt", "menu")
    };
    let both = occurrence("receipt", "card");
    let uses = vec![
        mobile_only,
        UsageOccurrence {
            viewport: Viewport::Mobile,
            ..both
        },
        both,
    ];
    let mut current = UsageAccumulator::default();
    let mut affected = UsageAccumulator::default();
    for occurrence in &uses {
        current.add(*occurrence);
        affected.add(*occurrence);
    }
    let link = |rows: Vec<UsageRow>| {
        rows.into_iter()
            .map(|row| (row.instance_key, row.viewport, row.instances, row.views))
            .collect::<Vec<_>>()
    };
    assert_eq!(
        link(current.into_current_rows()),
        [("card".to_owned(), Viewport::Mobile, 2, 2)],
    );
    // An affected row opens the comparison of its first link.
    assert_eq!(
        link(affected.into_rows()),
        [("menu".to_owned(), Viewport::Mobile, 2, 2)],
    );
    // Without an instance in every viewport, the row links its first.
    let mut single = UsageAccumulator::default();
    single.add(mobile_only);
    single.add(occurrence("receipt", "panel"));
    assert_eq!(
        link(single.into_current_rows()),
        [("menu".to_owned(), Viewport::Mobile, 2, 2)],
    );
}
