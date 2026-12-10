//! Intern distinct records without `order` and `source`, then name each reference by position.

use std::collections::HashMap;
use std::hash::Hash;

use crate::detail_positions::{InstancePosition, RangePosition, SlotPosition};
use crate::public_detail_file::{
    DetailFileUsage, DetailInputOwner, DetailInstanceRecord, DetailRangeRecord, DetailRangeTarget,
    DetailRecords, DetailSlotRecord,
};
use crate::usage::{
    CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord, ComponentRangeRecord,
    ComponentRangeTarget, ComponentSlotRecord,
};
use crate::wire_props::ComponentWireProps;

/// The fields that one table instance keeps, with each reference still named by its key.
#[derive(Clone, Copy, Eq, Hash, PartialEq)]
struct InstanceFields<'a> {
    key: &'a str,
    id: &'a str,
    component_id: &'a str,
    owner: &'a ComponentInputOwner,
    slot_key: Option<&'a str>,
    props: &'a ComponentWireProps,
    props_key: &'a str,
}

impl<'a> InstanceFields<'a> {
    fn of(record: &'a ComponentInstanceRecord) -> Self {
        Self {
            key: &record.key,
            id: &record.id,
            component_id: &record.component_id,
            owner: &record.owner,
            slot_key: record.slot_key.as_deref(),
            props: &record.props,
            props_key: &record.props_key,
        }
    }
}

/// The record table of one file while its views are encoded, in first-seen order.
#[derive(Default)]
pub(crate) struct TableWriter<'a> {
    instances: Interned<InstanceFields<'a>>,
    slots: Interned<&'a ComponentSlotRecord>,
    ranges: Interned<&'a ComponentRangeRecord>,
    instance_positions: HashMap<&'a str, InstancePosition>,
    slot_positions: HashMap<&'a str, SlotPosition>,
}

impl<'a> TableWriter<'a> {
    /// Intern a view's instances by saved order then key, its slots and its ranges.
    pub(crate) fn usage(&mut self, usage: &'a CatalogueUsage) -> DetailFileUsage {
        match usage {
            CatalogueUsage::Pending => DetailFileUsage::Pending,
            CatalogueUsage::Unavailable => DetailFileUsage::Unavailable,
            CatalogueUsage::Ready {
                instances,
                slots,
                ranges,
            } => {
                let mut ordered: Vec<_> = instances.iter().collect();
                ordered.sort_by(|left, right| {
                    left.order
                        .cmp(&right.order)
                        .then_with(|| left.key.cmp(&right.key))
                });
                DetailFileUsage::Ready {
                    instances: ordered
                        .into_iter()
                        .map(|record| {
                            let position =
                                InstancePosition(self.instances.intern(InstanceFields::of(record)));
                            first(&mut self.instance_positions, &record.key, position)
                        })
                        .collect(),
                    slots: slots
                        .iter()
                        .map(|record| {
                            let position = SlotPosition(self.slots.intern(record));
                            first(&mut self.slot_positions, &record.key, position)
                        })
                        .collect(),
                    ranges: ranges
                        .iter()
                        .map(|record| RangePosition(self.ranges.intern(record)))
                        .collect(),
                }
            }
        }
    }

    /// Write each reference as the position of the first table record with its key.
    /// Return `None` when a reference names a key that no table record holds.
    pub(crate) fn into_records(self) -> Option<DetailRecords> {
        let instance = |key: &str| self.instance_positions.get(key).copied();
        let slot = |key: &str| self.slot_positions.get(key).copied();
        let owner = |owner: &ComponentInputOwner| match owner {
            ComponentInputOwner::Entry => Some(DetailInputOwner::Entry),
            ComponentInputOwner::Instance { instance_key } => Some(DetailInputOwner::Instance {
                instance: instance(instance_key)?,
            }),
        };
        let instances = self
            .instances
            .records
            .iter()
            .map(|fields| {
                Some(DetailInstanceRecord {
                    id: fields.id.to_owned(),
                    component_id: fields.component_id.to_owned(),
                    owner: owner(fields.owner)?,
                    slot: match fields.slot_key {
                        Some(key) => Some(slot(key)?),
                        None => None,
                    },
                    props: fields.props.clone(),
                })
            })
            .collect::<Option<_>>()?;
        let slots = self
            .slots
            .records
            .iter()
            .map(|record| {
                Some(DetailSlotRecord {
                    instance: instance(&record.instance_key)?,
                    name: record.name.clone(),
                    owner: owner(&record.owner)?,
                    source_slot: match record.source_slot_key.as_deref() {
                        Some(key) => Some(slot(key)?),
                        None => None,
                    },
                })
            })
            .collect::<Option<_>>()?;
        let ranges = self
            .ranges
            .records
            .iter()
            .map(|record| {
                Some(DetailRangeRecord {
                    id: record.id.clone(),
                    target: match &record.target {
                        ComponentRangeTarget::Instance { instance_key } => {
                            DetailRangeTarget::Instance {
                                instance: instance(instance_key)?,
                            }
                        }
                        ComponentRangeTarget::Slot { slot_key } => DetailRangeTarget::Slot {
                            slot: slot(slot_key)?,
                        },
                        ComponentRangeTarget::Root => DetailRangeTarget::Root,
                    },
                    parent_id: record.parent_id.clone(),
                })
            })
            .collect::<Option<_>>()?;
        Some(DetailRecords {
            instances,
            slots,
            ranges,
        })
    }
}

/// Keep the position of the first table record that holds `key`.
fn first<'a, P: Copy>(positions: &mut HashMap<&'a str, P>, key: &'a str, position: P) -> P {
    positions.entry(key).or_insert(position);
    position
}

/// Distinct values in first-seen order, each with its position.
struct Interned<T> {
    positions: HashMap<T, usize>,
    records: Vec<T>,
}

impl<T> Default for Interned<T> {
    fn default() -> Self {
        Self {
            positions: HashMap::new(),
            records: Vec::new(),
        }
    }
}

impl<T: Copy + Eq + Hash> Interned<T> {
    fn intern(&mut self, record: T) -> usize {
        *self.positions.entry(record).or_insert_with(|| {
            self.records.push(record);
            self.records.len() - 1
        })
    }
}
