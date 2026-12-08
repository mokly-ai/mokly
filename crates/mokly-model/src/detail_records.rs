//! The checked record table of a detail file, with each key and props digest computed once.

use crate::detail_keys::{self, Keys};
use crate::detail_validation::{invalid, keyed_usage_props};
use crate::public_detail_file::{
    DetailFileUsage, DetailInputOwner, DetailInstanceRecord, DetailRangeRecord, DetailRangeTarget,
    DetailRecords, DetailSlotRecord,
};
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::usage::{
    ComponentInputOwner, ComponentRangeRecord, ComponentRangeTarget, ComponentSlotRecord,
};
use crate::wire_props::ComponentWireProps;

/// One instance record of a file's table, with the keys that the reader computed.
/// It holds no `order`, because each view that names it gives its own.
#[derive(Clone, Debug, PartialEq)]
pub struct TableInstance {
    /// Instance key computed from its preimage.
    pub key: String,
    /// Effective local instance id.
    pub id: String,
    /// Registered parent component path.
    pub component_id: String,
    /// Input owner, with the computed key of an owner instance.
    pub owner: ComponentInputOwner,
    /// Computed key of the original receiving slot.
    pub slot_key: Option<String>,
    /// The component's data props or the recorded props of a story component use.
    pub props: ComponentWireProps,
    /// Digest of the props.
    pub props_key: String,
}

/// The records of one file, each resolved, computed and checked once.
#[derive(Debug, Default, PartialEq)]
pub(crate) struct RecordTable {
    pub(crate) instances: Vec<TableInstance>,
    pub(crate) slots: Vec<ComponentSlotRecord>,
    pub(crate) ranges: Vec<ComponentRangeRecord>,
}

impl RecordTable {
    /// Resolve each record position once, compute each key and props digest once, and decode
    /// the props of each instance record once.
    pub(crate) fn read(records: DetailRecords) -> Result<Self, ReadError> {
        let DetailRecords {
            instances,
            slots,
            ranges,
        } = records;
        positions(&instances, &slots, &ranges)?;
        let keys = detail_keys::compute(&instances, &slots)?;
        let instances = instances
            .into_iter()
            .zip(&keys.instances)
            .map(|(record, key)| instance(record, key, &keys))
            .collect::<Result<_, _>>()?;
        let slots = slots
            .into_iter()
            .zip(&keys.slots)
            .map(|(record, key)| slot(record, key, &keys))
            .collect::<Result<_, _>>()?;
        let ranges = ranges
            .into_iter()
            .map(|record| range(record, &keys))
            .collect::<Result<_, _>>()?;
        Ok(Self {
            instances,
            slots,
            ranges,
        })
    }

    /// Require each position of a view to lie inside its table.
    pub(crate) fn check_view(&self, usage: &DetailFileUsage) -> Result<(), ReadError> {
        if let DetailFileUsage::Ready {
            instances,
            slots,
            ranges,
        } = usage
            && (instances
                .iter()
                .any(|position| *position >= self.instances.len())
                || slots.iter().any(|position| *position >= self.slots.len())
                || ranges.iter().any(|position| *position >= self.ranges.len()))
        {
            return Err(invalid(ContractViolation::UsageReference));
        }
        Ok(())
    }
}

/// Require each position inside a record to lie inside its table.
fn positions(
    instances: &[DetailInstanceRecord],
    slots: &[DetailSlotRecord],
    ranges: &[DetailRangeRecord],
) -> Result<(), ReadError> {
    let instance = |position: usize| position < instances.len();
    let slot = |position: usize| position < slots.len();
    let owner = |owner: &DetailInputOwner| match owner {
        DetailInputOwner::Entry => true,
        DetailInputOwner::Instance { instance: position } => instance(*position),
    };
    let valid = instances
        .iter()
        .all(|record| owner(&record.owner) && record.slot.is_none_or(slot))
        && slots.iter().all(|record| {
            instance(record.instance) && owner(&record.owner) && record.source_slot.is_none_or(slot)
        })
        && ranges.iter().all(|record| match record.target {
            DetailRangeTarget::Instance { instance: position } => instance(position),
            DetailRangeTarget::Slot { slot: position } => slot(position),
            DetailRangeTarget::Root => true,
        });
    if valid {
        Ok(())
    } else {
        Err(invalid(ContractViolation::UsageReference))
    }
}

fn instance(
    record: DetailInstanceRecord,
    key: &str,
    keys: &Keys,
) -> Result<TableInstance, ReadError> {
    #[cfg(test)]
    PROPS_DECODES.with(|decodes| decodes.set(decodes.get() + 1));
    let (_, props_key) = keyed_usage_props(&record.props)?;
    Ok(TableInstance {
        key: key.to_owned(),
        id: record.id,
        component_id: record.component_id,
        owner: owner(&record.owner, keys)?,
        slot_key: record
            .slot
            .map(|slot| computed(&keys.slots, slot))
            .transpose()?,
        props: record.props,
        props_key,
    })
}

fn slot(
    record: DetailSlotRecord,
    key: &str,
    keys: &Keys,
) -> Result<ComponentSlotRecord, ReadError> {
    Ok(ComponentSlotRecord {
        key: key.to_owned(),
        instance_key: computed(&keys.instances, record.instance)?,
        name: record.name,
        owner: owner(&record.owner, keys)?,
        source_slot_key: record
            .source_slot
            .map(|slot| computed(&keys.slots, slot))
            .transpose()?,
    })
}

fn range(record: DetailRangeRecord, keys: &Keys) -> Result<ComponentRangeRecord, ReadError> {
    let target = match record.target {
        DetailRangeTarget::Instance { instance } => ComponentRangeTarget::Instance {
            instance_key: computed(&keys.instances, instance)?,
        },
        DetailRangeTarget::Slot { slot } => ComponentRangeTarget::Slot {
            slot_key: computed(&keys.slots, slot)?,
        },
        DetailRangeTarget::Root => ComponentRangeTarget::Root,
    };
    Ok(ComponentRangeRecord {
        id: record.id,
        target,
        parent_id: record.parent_id,
    })
}

fn owner(owner: &DetailInputOwner, keys: &Keys) -> Result<ComponentInputOwner, ReadError> {
    Ok(match owner {
        DetailInputOwner::Entry => ComponentInputOwner::Entry,
        DetailInputOwner::Instance { instance } => ComponentInputOwner::Instance {
            instance_key: computed(&keys.instances, *instance)?,
        },
    })
}

fn computed(keys: &[String], position: usize) -> Result<String, ReadError> {
    keys.get(position)
        .cloned()
        .ok_or_else(|| invalid(ContractViolation::UsageReference))
}

#[cfg(test)]
thread_local! {
    static PROPS_DECODES: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

/// Count the instance props that this thread decoded while it read record tables.
#[cfg(test)]
pub(crate) fn props_decodes() -> usize {
    PROPS_DECODES.with(std::cell::Cell::get)
}
