//! Affected evidence shares the entry address and the instance strings of its usage view.

use std::collections::BTreeSet;
use std::slice;
use std::sync::Arc;

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::catalogue::{CatalogueModel, ModelEntry};
use mokly_model::review_affected::{ConsumerKind, ReviewSide};

use crate::comparison_address::address;
use crate::comparison_types::ViewKey;
use crate::comparison_views::{InstanceLink, UsageView};
use crate::move_types::{EntryPair, Pairing};
use crate::projection_tests::support::entry;

use super::collect;

/// One ready instance link of a usage view.
fn link(key: &str, component_id: &str, parent: Option<&str>) -> InstanceLink {
    InstanceLink {
        key: key.into(),
        component_id: component_id.into(),
        parent: parent.map(str::to_owned),
    }
}

/// An empty base, and a head whose entries are all added.
fn added(entries: Vec<ModelEntry>) -> (CatalogueModel, CatalogueModel, Pairing) {
    let pairing = Pairing {
        entries: (0..entries.len())
            .map(|index| EntryPair {
                before: None,
                after: Some(index),
                moved: false,
            })
            .collect(),
        ..Default::default()
    };
    let model = |entries: Vec<ModelEntry>| CatalogueModel {
        entries,
        folders: Vec::new(),
        sources: Vec::new(),
        color_schemes: vec![ColorScheme::Light],
    };
    (model(Vec::new()), model(entries), pairing)
}

/// The Home screen renders a Card instance, and the Card's inputs place a changed Badge
/// instance. Home and Card each get one evidence item from this one view.
#[test]
fn evidence_items_share_the_view_address_and_instance_strings() {
    let (before, after, pairing) = added(vec![
        entry("home", EntryKind::Screen, None),
        entry("card", EntryKind::Component, None),
        entry("badge", EntryKind::Component, None),
    ]);
    let view = UsageView {
        side: ReviewSide::After,
        entry: Arc::new(address(&after.entries[0])),
        component: false,
        key: ViewKey {
            viewport: Some(Viewport::Desktop),
            color_scheme: ColorScheme::Light,
        },
        instances: Some(vec![
            link("card-1", "card", None),
            link("badge-1", "badge", Some("card-1")),
        ]),
    };
    let impact = BTreeSet::from(["badge".to_owned()]);

    let records = collect(slice::from_ref(&view), &impact, &pairing, &before, &after).consumers;

    let chains: Vec<_> = records
        .iter()
        .map(|record| {
            let chains: Vec<Vec<_>> = record
                .evidence
                .iter()
                .map(|evidence| {
                    evidence
                        .via
                        .iter()
                        .map(|instance| (&*instance.component_id, &*instance.instance_key))
                        .collect()
                })
                .collect();
            (
                record.changed_component_id.as_str(),
                record.consumer.kind,
                record.consumer.path.as_str(),
                chains,
            )
        })
        .collect();
    assert_eq!(
        chains,
        [
            (
                "badge",
                ConsumerKind::Component,
                "card",
                vec![vec![("badge", "badge-1")]]
            ),
            (
                "badge",
                ConsumerKind::Screen,
                "home",
                vec![vec![("card", "card-1"), ("badge", "badge-1")]]
            ),
        ]
    );
    let [in_card, in_home] = [&records[0].evidence[0], &records[1].evidence[0]];
    let links = view.instances.as_deref().unwrap();
    let [card, badge] = [&links[0], &links[1]];
    let copies: Vec<_> = [
        (
            "card evidence address",
            Arc::ptr_eq(&in_card.context.entry, &view.entry),
        ),
        (
            "card evidence badge path",
            Arc::ptr_eq(&in_card.via[0].component_id, &badge.component_id),
        ),
        (
            "card evidence badge key",
            Arc::ptr_eq(&in_card.via[0].instance_key, &badge.key),
        ),
        (
            "home evidence address",
            Arc::ptr_eq(&in_home.context.entry, &view.entry),
        ),
        (
            "home evidence card path",
            Arc::ptr_eq(&in_home.via[0].component_id, &card.component_id),
        ),
        (
            "home evidence card key",
            Arc::ptr_eq(&in_home.via[0].instance_key, &card.key),
        ),
        (
            "home evidence badge path",
            Arc::ptr_eq(&in_home.via[1].component_id, &badge.component_id),
        ),
        (
            "home evidence badge key",
            Arc::ptr_eq(&in_home.via[1].instance_key, &badge.key),
        ),
    ]
    .into_iter()
    .filter_map(|(value, shared)| (!shared).then_some(value))
    .collect();
    assert_eq!(
        copies,
        Vec::<&str>::new(),
        "these evidence values copy the usage view's allocations"
    );
}
