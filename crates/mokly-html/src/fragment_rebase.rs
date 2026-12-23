//! Cached fragments use entry-local identities; grafting binds their outer input scope.

use std::collections::BTreeMap;

use mokly_model::instance_edits::InstanceEdits;
use mokly_model::material::{instance_key, slot_key};
use mokly_model::usage::{ComponentInputOwner, ComponentInstanceRecord, ComponentSlotRecord};

use crate::context::Context;
use crate::tree::{Node, RegionKind};

/// The view keys of a fragment's instances and slots, by their fragment-local keys.
struct ViewKeys {
    instances: BTreeMap<String, String>,
    slots: BTreeMap<String, String>,
}

/// The edits of the fragment's instances, by the fragment-local keys that its render uses.
pub(crate) fn local_edits(
    instances: &[ComponentInstanceRecord],
    slots: &[ComponentSlotRecord],
    context: &Context,
    edits: &InstanceEdits,
) -> InstanceEdits {
    view_keys(instances, slots, context)
        .instances
        .into_iter()
        .filter_map(|(local, view)| Some((local, edits.get(&view)?.clone())))
        .collect()
}

fn view_keys(
    instances: &[ComponentInstanceRecord],
    slots: &[ComponentSlotRecord],
    context: &Context,
) -> ViewKeys {
    let mut instance_keys = BTreeMap::new();
    let mut slot_keys: BTreeMap<String, String> = BTreeMap::new();
    for _ in 0..=instances.len() + slots.len() {
        let previous = instance_keys.len() + slot_keys.len();
        for instance in instances.iter() {
            if instance_keys.contains_key(&instance.key) {
                continue;
            }
            let Some(owner) = owner(&instance.owner, &instance_keys, context) else {
                continue;
            };
            let slot = match &instance.slot_key {
                Some(key) => match slot_keys.get(key) {
                    Some(key) => Some(key.as_str()),
                    None => continue,
                },
                None => None,
            };
            let key = instance_key(&owner, slot, &instance.id);
            instance_keys.insert(instance.key.clone(), key);
        }
        for slot in slots.iter() {
            if let Some(instance) = instance_keys.get(&slot.instance_key) {
                let key = slot_key(instance, &slot.name);
                slot_keys.insert(slot.key.clone(), key);
            }
        }
        if previous == instance_keys.len() + slot_keys.len() {
            break;
        }
    }
    ViewKeys {
        instances: instance_keys,
        slots: slot_keys,
    }
}

pub(crate) fn rebase(
    nodes: &mut [Node],
    instances: &mut [ComponentInstanceRecord],
    slots: &mut [ComponentSlotRecord],
    context: &Context,
) {
    let ViewKeys {
        instances: instance_keys,
        slots: slot_keys,
    } = view_keys(instances, slots, context);
    for instance in instances {
        instance.owner = owner(&instance.owner, &instance_keys, context)
            .expect("fragment instance owners were validated before rebasing");
        instance.slot_key = instance
            .slot_key
            .as_ref()
            .and_then(|key| slot_keys.get(key).cloned());
        instance.key = instance_keys[&instance.key].clone();
    }
    for slot in slots {
        slot.owner = owner(&slot.owner, &instance_keys, context)
            .expect("fragment slot owners were validated before rebasing");
        slot.instance_key = instance_keys[&slot.instance_key].clone();
        slot.key = slot_keys[&slot.key].clone();
        slot.source_slot_key = slot
            .source_slot_key
            .as_ref()
            .and_then(|key| slot_keys.get(key).cloned());
    }
    regions(nodes, &instance_keys, &slot_keys, context);
}

fn owner(
    value: &ComponentInputOwner,
    keys: &BTreeMap<String, String>,
    context: &Context,
) -> Option<ComponentInputOwner> {
    Some(match value {
        ComponentInputOwner::Entry => context.owner.clone(),
        ComponentInputOwner::Instance { instance_key } => ComponentInputOwner::Instance {
            instance_key: keys.get(instance_key)?.clone(),
        },
    })
}

fn regions(
    nodes: &mut [Node],
    instances: &BTreeMap<String, String>,
    slots: &BTreeMap<String, String>,
    context: &Context,
) {
    let mut pending: Vec<_> = nodes.iter_mut().rev().collect();
    while let Some(node) = pending.pop() {
        match node {
            Node::Region { region, children } => {
                match &mut region.kind {
                    RegionKind::Instance { key, .. } => {
                        if let Some(rebased) = instances.get(key) {
                            *key = rebased.clone();
                        }
                    }
                    RegionKind::Slot {
                        key,
                        instance_key,
                        owner: input_owner,
                        ..
                    } => {
                        if let Some(rebased) = slots.get(key) {
                            *key = rebased.clone();
                        }
                        if let Some(rebased) = instances.get(instance_key) {
                            *instance_key = rebased.clone();
                        }
                        if let Some(rebased) = owner(input_owner, instances, context) {
                            *input_owner = rebased;
                        }
                    }
                    _ => {}
                }
                pending.extend(children.iter_mut().rev());
            }
            Node::Element(element) => pending.extend(element.children.iter_mut().rev()),
            _ => {}
        }
    }
}
