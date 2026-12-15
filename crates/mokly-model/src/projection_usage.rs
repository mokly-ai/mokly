//! Usage rows from settled current usage and comparison evidence.

use std::collections::{BTreeMap, BTreeSet};

use crate::axes::{ColorScheme, EntryKind, Viewport};
use crate::public_detail::{EntryDetail, UsageRow, VisualKind, Workspace};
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
                    instances: Vec::new(),
                    views: BTreeSet::new(),
                    direct: false,
                });
                position
            });
        let group = &mut self.groups[*position];
        match group
            .instances
            .iter_mut()
            .find(|instance| instance.first.instance_key == occurrence.instance_key)
        {
            Some(instance) => {
                instance.viewports.insert(occurrence.viewport);
            }
            None => group.instances.push(InstanceUses {
                first: occurrence,
                viewports: BTreeSet::from([occurrence.viewport]),
            }),
        }
        group
            .views
            .insert((occurrence.viewport, occurrence.color_scheme));
        group.direct |= occurrence.direct;
    }

    /// Finish the rows with their counts and first destinations, as an
    /// affected consumer opens the comparison of its first link.
    pub fn into_rows(self) -> Vec<UsageRow> {
        self.groups
            .into_iter()
            .map(|group| {
                let first = group.first;
                group.row(first)
            })
            .collect()
    }

    /// Finish the rows of current consumers. Each row links its first instance
    /// that every viewport of its uses holds, else its first instance, so the
    /// link selects in whichever viewport the reader shows.
    pub fn into_current_rows(self) -> Vec<UsageRow> {
        self.groups
            .into_iter()
            .map(|group| {
                let viewports: BTreeSet<Viewport> = group
                    .instances
                    .iter()
                    .flat_map(|uses| uses.viewports.iter().copied())
                    .collect();
                let first = group
                    .instances
                    .iter()
                    .find(|uses| uses.viewports == viewports)
                    .map_or(group.first, |uses| uses.first);
                group.row(first)
            })
            .collect()
    }
}

struct Group<'a> {
    first: UsageOccurrence<'a>,
    /// Each distinct instance in the order of its first use.
    instances: Vec<InstanceUses<'a>>,
    views: BTreeSet<(Viewport, ColorScheme)>,
    direct: bool,
}

/// One instance's first use and the viewports that hold it.
struct InstanceUses<'a> {
    first: UsageOccurrence<'a>,
    viewports: BTreeSet<Viewport>,
}

impl Group<'_> {
    fn row(self, first: UsageOccurrence<'_>) -> UsageRow {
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
    details: &BTreeMap<String, &EntryDetail>,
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
                .variant_of()
                .map(|_| component.fields().entry.path.as_str())
        })
        .collect();
    let titles: BTreeMap<_, _> = index
        .screens
        .iter()
        .map(|entry| entry.fields())
        .map(|entry| (&entry.entry.path, &entry.entry.title))
        .chain(
            index
                .components
                .iter()
                .map(|entry| entry.fields())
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
        .filter(|component| component.variant_of().is_none())
        .map(|component| {
            let path = component.fields().entry.path.as_str();
            (
                path,
                rows_by_component
                    .remove(path)
                    .unwrap_or_default()
                    .into_current_rows(),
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
