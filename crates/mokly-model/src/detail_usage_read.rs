//! The records of one view, built from its positions only when a caller reads that view.

use std::collections::HashMap;

use crate::detail_records::{RecordTable, TableInstance};
use crate::public_detail_file::DetailFileUsage;
use crate::usage::{
    ComponentInputOwner, ComponentInstanceRecord, ComponentRangeRecord, ComponentSlotRecord,
};

/// The usage of one view. A ready usage holds references into the record table, never a copy.
#[derive(Clone, Debug, PartialEq)]
pub enum UsageRead<'a> {
    /// The first render is pending.
    Pending,
    /// Usage is unavailable.
    Unavailable,
    /// The records that the view names.
    Ready {
        /// Instances in key order, each with the order that this view gives it.
        instances: Vec<ViewInstance<'a>>,
        /// Slots in key order.
        slots: Vec<&'a ComponentSlotRecord>,
        /// Regions in tree order.
        ranges: Vec<&'a ComponentRangeRecord>,
    },
}

/// One instance of a view: the shared table record and the order that the view gives it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ViewInstance<'a> {
    /// The table record, shared by every view that names it.
    pub record: &'a TableInstance,
    /// Zero-based place among the instances of its owner and slot scope in the view's list.
    pub order: u64,
}

impl ViewInstance<'_> {
    /// Copy the record and its order into one owned in-memory record, without `source`.
    pub fn to_record(&self) -> ComponentInstanceRecord {
        ComponentInstanceRecord {
            key: self.record.key.clone(),
            id: self.record.id.clone(),
            component_id: self.record.component_id.clone(),
            owner: self.record.owner.clone(),
            slot_key: self.record.slot_key.clone(),
            order: self.order,
            props: self.record.props.clone(),
            props_key: self.record.props_key.clone(),
            source: None,
        }
    }
}

/// The records of a ready view in the order of its encoded lists.
pub(crate) struct EncodedUsage<'a> {
    pub(crate) instances: Vec<ViewInstance<'a>>,
    pub(crate) slots: Vec<&'a ComponentSlotRecord>,
    pub(crate) ranges: Vec<&'a ComponentRangeRecord>,
}

/// Look up a ready view's positions in their encoded order, and give each instance the order
/// of its place among the instances of its `(owner key, slot key)` scope.
pub(crate) fn encoded<'a>(
    table: &'a RecordTable,
    instances: &[usize],
    slots: &[usize],
    ranges: &[usize],
) -> EncodedUsage<'a> {
    let mut scopes: HashMap<(Option<&str>, Option<&str>), u64> = HashMap::new();
    let instances = instances
        .iter()
        .filter_map(|position| table.instances.get(*position))
        .map(|record| {
            let owner = match &record.owner {
                ComponentInputOwner::Entry => None,
                ComponentInputOwner::Instance { instance_key } => Some(instance_key.as_str()),
            };
            let place = scopes
                .entry((owner, record.slot_key.as_deref()))
                .or_default();
            let order = *place;
            *place += 1;
            ViewInstance { record, order }
        })
        .collect();
    EncodedUsage {
        instances,
        slots: slots
            .iter()
            .filter_map(|position| table.slots.get(*position))
            .collect(),
        ranges: ranges
            .iter()
            .filter_map(|position| table.ranges.get(*position))
            .collect(),
    }
}

/// Build the usage of a view, with its instances in key order.
pub(crate) fn read<'a>(table: &'a RecordTable, usage: &DetailFileUsage) -> UsageRead<'a> {
    match usage {
        DetailFileUsage::Pending => UsageRead::Pending,
        DetailFileUsage::Unavailable => UsageRead::Unavailable,
        DetailFileUsage::Ready {
            instances,
            slots,
            ranges,
        } => {
            let EncodedUsage {
                mut instances,
                slots,
                ranges,
            } = encoded(table, instances, slots, ranges);
            instances.sort_by(|left, right| left.record.key.cmp(&right.record.key));
            UsageRead::Ready {
                instances,
                slots,
                ranges,
            }
        }
    }
}
