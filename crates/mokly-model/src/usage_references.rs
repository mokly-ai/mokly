//! Complete acyclic input graphs and physical region ordering of one view.

use std::collections::{BTreeMap, BTreeSet};

use crate::axes::EntryKind;
use crate::detail_context::invalid;
use crate::detail_records::TableInstance;
use crate::public_records::CatalogueComponent;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::usage::{
    ComponentInputOwner, ComponentInstanceRecord, ComponentRangeRecord, ComponentRangeTarget,
    ComponentSlotRecord,
};
use crate::usage_schemas::UsageSchemas;

/// The fields of one instance of a view that its references name.
pub(crate) struct InstanceRef<'a> {
    key: &'a str,
    owner: Option<&'a str>,
    slot_key: Option<&'a str>,
    component_id: &'a str,
}

impl<'a> InstanceRef<'a> {
    /// The fields of an in-memory record.
    pub(crate) fn of_record(record: &'a ComponentInstanceRecord) -> Self {
        Self {
            key: &record.key,
            owner: owner_key(&record.owner),
            slot_key: record.slot_key.as_deref(),
            component_id: &record.component_id,
        }
    }

    /// The fields of a table record of a read file.
    pub(crate) fn of_table(record: &'a TableInstance) -> Self {
        Self {
            key: &record.key,
            owner: owner_key(&record.owner),
            slot_key: record.slot_key.as_deref(),
            component_id: &record.component_id,
        }
    }
}

/// The key of an owner instance, or none for the entry.
pub(crate) fn owner_key(owner: &ComponentInputOwner) -> Option<&str> {
    match owner {
        ComponentInputOwner::Entry => None,
        ComponentInputOwner::Instance { instance_key } => Some(instance_key),
    }
}

/// Check the references, the slot names, the cycles and the regions of one view by key.
/// The caller has checked that each key occurs once in the view.
pub(crate) fn validate<'a>(
    instances: impl IntoIterator<Item = InstanceRef<'a>>,
    slots: impl IntoIterator<Item = &'a ComponentSlotRecord>,
    ranges: impl IntoIterator<Item = &'a ComponentRangeRecord>,
    kind: EntryKind,
    schemas: &UsageSchemas<'_>,
) -> Result<(), ReadError> {
    let instances: BTreeMap<_, _> = instances
        .into_iter()
        .map(|instance| (instance.key, instance))
        .collect();
    let slots: BTreeMap<_, _> = slots
        .into_iter()
        .map(|slot| (slot.key.as_str(), slot))
        .collect();
    let mut graph: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for instance in instances.values() {
        let mut edges = Vec::new();
        if let Some(owner) = instance.owner {
            if !instances.contains_key(owner) {
                return Err(invalid(ContractViolation::UsageReference));
            }
            edges.push(format!("i:{owner}"));
        }
        if let Some(slot) = instance.slot_key {
            let slot = slots
                .get(slot)
                .ok_or_else(|| invalid(ContractViolation::UsageReference))?;
            if owner_key(&slot.owner) != instance.owner {
                return Err(invalid(ContractViolation::UsageReference));
            }
            edges.push(format!("s:{}", slot.key));
        }
        graph.insert(format!("i:{}", instance.key), edges);
    }
    for slot in slots.values() {
        let receiver = instances
            .get(slot.instance_key.as_str())
            .ok_or_else(|| invalid(ContractViolation::UsageReference))?;
        let component = schemas
            .component(receiver.component_id)
            .map(CatalogueComponent::fields)
            .ok_or_else(|| invalid(ContractViolation::UsageReference))?;
        if component.story.is_none() && !component.slots.contains(&slot.name) {
            return Err(invalid(ContractViolation::UsageReference));
        }
        let mut edges = vec![format!("i:{}", receiver.key)];
        if let Some(owner) = owner_key(&slot.owner) {
            if !instances.contains_key(owner) {
                return Err(invalid(ContractViolation::UsageReference));
            }
            edges.push(format!("i:{owner}"));
        }
        if let Some(source) = &slot.source_slot_key {
            let source = slots
                .get(source.as_str())
                .ok_or_else(|| invalid(ContractViolation::UsageReference))?;
            if owner_key(&source.owner) != owner_key(&slot.owner) {
                return Err(invalid(ContractViolation::UsageReference));
            }
            edges.push(format!("s:{}", source.key));
        }
        graph.insert(format!("s:{}", slot.key), edges);
    }
    let mut done = BTreeSet::new();
    for key in graph.keys() {
        if !acyclic(key, &graph, &mut BTreeSet::new(), &mut done) {
            return Err(invalid(ContractViolation::UsageCycle));
        }
    }
    let mut stack: Vec<&str> = Vec::new();
    let mut placed = BTreeSet::new();
    let mut roots = 0;
    for (position, range) in ranges.into_iter().enumerate() {
        if range.id != format!("r-{position}") {
            return Err(invalid(ContractViolation::UsageRange));
        }
        if let Some(parent) = range.parent_id.as_deref() {
            while stack.last().is_some_and(|last| *last != parent) {
                stack.pop();
            }
            if stack.is_empty() {
                return Err(invalid(ContractViolation::UsageRange));
            }
        } else {
            stack.clear();
        }
        match &range.target {
            ComponentRangeTarget::Instance { instance_key } => {
                if !instances.contains_key(instance_key.as_str()) {
                    return Err(invalid(ContractViolation::UsageReference));
                }
                placed.insert(instance_key.as_str());
            }
            ComponentRangeTarget::Slot { slot_key } => {
                if !slots.contains_key(slot_key.as_str()) {
                    return Err(invalid(ContractViolation::UsageReference));
                }
            }
            ComponentRangeTarget::Root => {
                roots += 1;
                if position != 0 || range.parent_id.is_some() {
                    return Err(invalid(ContractViolation::UsageRange));
                }
            }
        }
        if kind == EntryKind::Component && position > 0 && stack.first().copied() != Some("r-0") {
            return Err(invalid(ContractViolation::UsageRange));
        }
        stack.push(&range.id);
    }
    if roots != usize::from(kind == EntryKind::Component) || placed.len() != instances.len() {
        return Err(invalid(ContractViolation::UsageRange));
    }
    Ok(())
}

fn acyclic(
    key: &str,
    graph: &BTreeMap<String, Vec<String>>,
    active: &mut BTreeSet<String>,
    done: &mut BTreeSet<String>,
) -> bool {
    let mut pending = vec![(key, false)];
    while let Some((key, leaving)) = pending.pop() {
        if leaving {
            active.remove(key);
            done.insert(key.into());
            continue;
        }
        if done.contains(key) {
            continue;
        }
        if !active.insert(key.into()) {
            return false;
        }
        pending.push((key, true));
        pending.extend(
            graph
                .get(key)
                .into_iter()
                .flatten()
                .rev()
                .map(|next| (next.as_str(), false)),
        );
    }
    true
}
