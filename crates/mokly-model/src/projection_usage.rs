//! Usage rows from settled current usage and comparison evidence.

use std::collections::{BTreeMap, BTreeSet};

use crate::axes::{ColorScheme, EntryKind, Viewport};
use crate::public_detail::{EntryDetailV5, UsageRow, VisualKind, Workspace};
use crate::public_index::CatalogueReadModel;
use crate::usage::{CatalogueUsage, ComponentInputOwner};

/// Fields that must match for uses to share a row.
#[derive(Clone, Copy, Eq, Ord, PartialEq, PartialOrd)]
pub struct UsageConsumer<'a> {
    /// Consuming screen or component entry path.
    pub entry_path: &'a str,
    /// Consuming entry kind.
    pub entry_kind: VisualKind,
    /// Consuming entry title.
    pub title: &'a str,
    /// Whether the consumer is historical.
    pub removed: bool,
    /// Whether this use can open a comparison.
    pub comparison_eligible: bool,
}

/// One use of a component before projection to the public usage lists.
#[derive(Clone, Copy)]
pub struct UsageOccurrence<'a> {
    /// Consumer fields used for grouping.
    pub consumer: UsageConsumer<'a>,
    /// Viewport of the use.
    pub viewport: Viewport,
    /// Color scheme of the use.
    pub color_scheme: ColorScheme,
    /// Scoped instance key of the use.
    pub instance_key: &'a str,
    /// Whether the entry directly owns the instance.
    pub direct: bool,
}

/// Group ordered uses by consumer and retain each group's first destination.
pub fn group(uses: Vec<UsageOccurrence<'_>>) -> Vec<UsageRow> {
    let mut rows = UsageAccumulator::default();
    for occurrence in uses {
        rows.add(occurrence);
    }
    rows.into_rows()
}

/// Accumulates uses by consumer in the order of each group's first use.
#[derive(Default)]
pub struct UsageAccumulator<'a> {
    positions: BTreeMap<UsageConsumer<'a>, usize>,
    groups: Vec<Group<'a>>,
}

impl<'a> UsageAccumulator<'a> {
    /// Record this use's instance, view, and direct-use status for its group.
    pub fn add(&mut self, occurrence: UsageOccurrence<'a>) {
        let position = self
            .positions
            .entry(occurrence.consumer)
            .or_insert_with(|| {
                let position = self.groups.len();
                self.groups.push(Group {
                    first: occurrence,
                    instances: BTreeSet::new(),
                    views: BTreeSet::new(),
                    direct: false,
                });
                position
            });
        let group = &mut self.groups[*position];
        group.instances.insert(occurrence.instance_key);
        group
            .views
            .insert((occurrence.viewport, occurrence.color_scheme));
        group.direct |= occurrence.direct;
    }

    /// Finish the rows with their counts and first destinations.
    pub fn into_rows(self) -> Vec<UsageRow> {
        self.groups.into_iter().map(Group::row).collect()
    }
}

struct Group<'a> {
    first: UsageOccurrence<'a>,
    instances: BTreeSet<&'a str>,
    views: BTreeSet<(Viewport, ColorScheme)>,
    direct: bool,
}

impl Group<'_> {
    fn row(self) -> UsageRow {
        let first = self.first;
        UsageRow {
            entry_path: first.consumer.entry_path.to_owned(),
            entry_kind: first.consumer.entry_kind,
            title: first.consumer.title.to_owned(),
            viewport: first.viewport,
            color_scheme: first.color_scheme,
            instance_key: first.instance_key.to_owned(),
            direct: self.direct,
            removed: first.consumer.removed,
            comparison_eligible: first.consumer.comparison_eligible,
            instances: u32::try_from(self.instances.len()).unwrap_or(u32::MAX),
            views: u32::try_from(self.views.len()).unwrap_or(u32::MAX),
        }
    }
}

/// Omit unproven lists; install complete consumers once all visual usage is ready.
pub fn workspaces(
    details: &BTreeMap<String, &EntryDetailV5>,
    index: &CatalogueReadModel,
) -> BTreeMap<String, Workspace> {
    let ready = details
        .values()
        .flat_map(|detail| &detail.views)
        .all(|view| matches!(view.usage, CatalogueUsage::Ready { .. }));
    if !ready {
        return BTreeMap::new();
    }
    let variants: BTreeSet<&str> = index
        .components
        .iter()
        .filter_map(|component| {
            component
                .variant_of
                .as_ref()
                .map(|_| component.entry.path.as_str())
        })
        .collect();
    let titles: BTreeMap<_, _> = index
        .screens
        .iter()
        .map(|entry| (&entry.entry.path, &entry.entry.title))
        .chain(
            index
                .components
                .iter()
                .map(|entry| (&entry.entry.path, &entry.entry.title)),
        )
        .collect();
    let mut rows_by_component = BTreeMap::<&str, UsageAccumulator<'_>>::new();
    for (path, detail) in details.iter() {
        let Some(title) = titles.get(path) else {
            continue;
        };
        let consumer = UsageConsumer {
            entry_path: path,
            entry_kind: if detail.entry.kind == EntryKind::Screen {
                VisualKind::Screen
            } else {
                VisualKind::Component
            },
            title,
            removed: false,
            comparison_eligible: false,
        };
        for view in &detail.views {
            let CatalogueUsage::Ready { instances, .. } = &view.usage else {
                continue;
            };
            for instance in instances {
                rows_by_component
                    .entry(&instance.component_id)
                    .or_default()
                    .add(UsageOccurrence {
                        consumer,
                        viewport: view.viewport,
                        color_scheme: view.color_scheme,
                        instance_key: &instance.key,
                        direct: matches!(instance.owner, ComponentInputOwner::Entry),
                    });
            }
        }
    }
    let mut lists: BTreeMap<_, _> = index
        .components
        .iter()
        .filter(|component| component.variant_of.is_none())
        .map(|component| {
            let path = component.entry.path.as_str();
            (
                path,
                rows_by_component
                    .remove(path)
                    .unwrap_or_default()
                    .into_rows(),
            )
        })
        .collect();
    let mut workspaces = BTreeMap::new();
    for (path, detail) in details {
        if matches!(detail.entry.kind, EntryKind::Screen | EntryKind::Component) {
            let component_parent =
                detail.entry.kind == EntryKind::Component && !variants.contains(path.as_str());
            workspaces.insert(
                path.clone(),
                Workspace {
                    comparison_eligible: false,
                    used_by: (!variants.contains(path.as_str())).then(|| {
                        if component_parent {
                            lists.remove(path.as_str()).unwrap_or_default()
                        } else {
                            Vec::new()
                        }
                    }),
                    affected: (!variants.contains(path.as_str())).then(Vec::new),
                    related_components: Vec::new(),
                    input_changes: Vec::new(),
                },
            );
        }
    }
    workspaces
}

#[cfg(test)]
#[path = "_tests_/projection_usage_tests.rs"]
mod projection_usage_tests;

#[cfg(test)]
#[path = "_tests_/usage_row_tests.rs"]
mod usage_row_tests;
