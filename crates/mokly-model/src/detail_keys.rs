//! Compute each instance and slot key of a record table once, without recursion.
//!
//! The key inputs are an instance's owner instance and receiving slot, and a slot's receiving
//! instance. The walk keeps its own stack of visiting and done marks, so a long owner chain
//! cannot overflow the call stack, and a cycle of key inputs stops the read.

use crate::detail_positions::{InstancePosition, SlotPosition};
use crate::detail_validation::invalid;
use crate::material;
use crate::public_detail_file::{DetailInputOwner, DetailInstanceRecord, DetailSlotRecord};
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::usage::ComponentInputOwner;

/// The computed key of each table record, by position.
pub(crate) struct Keys {
    /// One key for each instance record.
    pub(crate) instances: Vec<String>,
    /// One key for each slot record.
    pub(crate) slots: Vec<String>,
}

impl Keys {
    /// Read the key of an instance record at its table position.
    pub(crate) fn instance_key(&self, position: InstancePosition) -> Result<String, ReadError> {
        key_at(&self.instances, position.0)
    }

    /// Read the key of a slot record at its table position.
    pub(crate) fn slot_key(&self, position: SlotPosition) -> Result<String, ReadError> {
        key_at(&self.slots, position.0)
    }
}

fn key_at(keys: &[String], position: usize) -> Result<String, ReadError> {
    keys.get(position)
        .cloned()
        .ok_or_else(|| invalid(ContractViolation::UsageReference))
}

fn instance_node(position: InstancePosition) -> usize {
    position.0
}

fn slot_node(instance_count: usize, position: SlotPosition) -> usize {
    instance_count.saturating_add(position.0)
}

#[derive(Clone, Copy, PartialEq)]
enum Mark {
    New,
    Visiting,
    Done,
}

/// Compute every key. The caller has checked that each position lies inside its table.
pub(crate) fn compute(
    instances: &[DetailInstanceRecord],
    slots: &[DetailSlotRecord],
) -> Result<Keys, ReadError> {
    let count = instances.len();
    let total = count + slots.len();
    let mut keys: Vec<Option<String>> = vec![None; total];
    let mut marks = vec![Mark::New; total];
    let mut pending = Vec::new();
    for start in 0..total {
        pending.push((start, false));
        while let Some((node, leaving)) = pending.pop() {
            let Some(mark) = marks.get_mut(node) else {
                return Err(invalid(ContractViolation::UsageReference));
            };
            if leaving {
                *mark = Mark::Done;
                let key = key(node, instances, slots, &keys)?;
                if let Some(slot) = keys.get_mut(node) {
                    *slot = Some(key);
                }
                continue;
            }
            match *mark {
                Mark::Done => continue,
                Mark::Visiting => return Err(invalid(ContractViolation::UsageCycle)),
                Mark::New => *mark = Mark::Visiting,
            }
            pending.push((node, true));
            match node.checked_sub(count) {
                None => {
                    if let Some(record) = instances.get(node) {
                        if let DetailInputOwner::Instance { instance } = record.owner {
                            pending.push((instance_node(instance), false));
                        }
                        if let Some(slot) = record.slot {
                            pending.push((slot_node(count, slot), false));
                        }
                    }
                }
                Some(slot) => {
                    if let Some(record) = slots.get(slot) {
                        pending.push((instance_node(record.instance), false));
                    }
                }
            }
        }
    }
    let mut computed = keys
        .into_iter()
        .collect::<Option<Vec<_>>>()
        .ok_or_else(cycle)?;
    let slots = computed.split_off(count);
    Ok(Keys {
        instances: computed,
        slots,
    })
}

/// Hash the preimage of one record whose key inputs are already computed.
fn key(
    node: usize,
    instances: &[DetailInstanceRecord],
    slots: &[DetailSlotRecord],
    keys: &[Option<String>],
) -> Result<String, ReadError> {
    let count = instances.len();
    let computed = |position: usize| keys.get(position).cloned().flatten().ok_or_else(cycle);
    #[cfg(test)]
    KEY_COMPUTATIONS.with(|computations| computations.set(computations.get() + 1));
    match node.checked_sub(count) {
        None => {
            let record = instances.get(node).ok_or_else(cycle)?;
            let owner = match record.owner {
                DetailInputOwner::Entry => ComponentInputOwner::Entry,
                DetailInputOwner::Instance { instance } => ComponentInputOwner::Instance {
                    instance_key: computed(instance_node(instance))?,
                },
            };
            let slot = record
                .slot
                .map(|slot| computed(slot_node(count, slot)))
                .transpose()?;
            Ok(material::instance_key(&owner, slot.as_deref(), &record.id))
        }
        Some(slot) => {
            let record = slots.get(slot).ok_or_else(cycle)?;
            Ok(material::slot_key(
                &computed(instance_node(record.instance))?,
                &record.name,
            ))
        }
    }
}

fn cycle() -> ReadError {
    invalid(ContractViolation::UsageCycle)
}

#[cfg(test)]
thread_local! {
    static KEY_COMPUTATIONS: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

/// Count the instance and slot keys that this thread computed.
#[cfg(test)]
pub(crate) fn key_computations() -> usize {
    KEY_COMPUTATIONS.with(std::cell::Cell::get)
}
