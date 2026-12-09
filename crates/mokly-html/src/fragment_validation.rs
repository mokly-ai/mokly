//! Authenticate fragment input records before interpreting their comment regions.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::catalogue::EntryContent;
use mokly_model::diagnostic::AuthoringKind;
use mokly_model::fixed;
use mokly_model::material::{decode_keyed, instance_key, slot_key};
use mokly_model::usage::ComponentInputOwner;

use crate::diagnostic_code::Code;
use crate::error::{InternalError, Result, invalid};
use crate::fragment::Fragment;
use crate::props;
use crate::tree::{self, Node, RegionKind};

pub(crate) fn records(fragment: &Fragment, catalogue: &PreparedCatalogue) -> Result<()> {
    for style in &fragment.styles {
        for owner in style.owners.iter().chain(
            style
                .attribution
                .iter()
                .flatten()
                .flat_map(|record| &record.owners),
        ) {
            if !catalogue.model.entries.iter().any(|entry| {
                &entry.metadata.path == owner
                    && entry.metadata.variant_of.is_none()
                    && matches!(entry.content, EntryContent::Component { .. })
            }) {
                return Err(invalid(
                    Code::BuildInvalid,
                    fixed!("collected style has an unknown component owner"),
                ));
            }
        }
    }
    let mut marker_ids = BTreeSet::new();
    if fragment
        .markers
        .iter()
        .any(|marker| marker.id.is_empty() || !marker_ids.insert(&marker.id))
    {
        return Err(invalid(
            Code::BuildInvalid,
            fixed!("duplicate authenticated fragment marker id"),
        ));
    }
    let mut keys = BTreeSet::new();
    let mut scopes: BTreeMap<String, BTreeSet<u64>> = BTreeMap::new();
    for instance in &fragment.instances {
        keys.insert(instance.key.clone());
        let decoded = decode_keyed(&instance.props).ok();
        let component = catalogue.model.entries.iter().find(|entry| {
            entry.metadata.path == instance.component_id && entry.metadata.variant_of.is_none()
        });
        let story = component.and_then(|component| {
            if let EntryContent::Component { from_stories, .. } = &component.content {
                Some(*from_stories)
            } else {
                None
            }
        });
        if story.is_none()
            || instance_key(&instance.owner, instance.slot_key.as_deref(), &instance.id)
                != instance.key
            || decoded.as_ref().map(|(_, key)| key) != Some(&instance.props_key)
        {
            return Err(invalid(
                Code::BuildInvalid,
                fixed!("forged fragment instance metadata"),
            ));
        }
        if let (Some(false), Some((values, _))) = (story, decoded.as_ref()) {
            let validator = catalogue
                .prop_validators
                .get(&instance.component_id)
                .ok_or_else(|| InternalError::MissingPropValidator {
                    entry: instance.component_id.clone(),
                })?;
            props::validate_prepared_for(
                validator,
                values,
                &instance.component_id,
                AuthoringKind::JavaScript,
            )?;
        }
        let scope = format!("{:?}/{:?}", instance.owner, instance.slot_key);
        if !scopes.entry(scope).or_default().insert(instance.order) {
            return Err(invalid(
                Code::BuildInvalid,
                fixed!("duplicate fragment input order"),
            ));
        }
    }
    if scopes
        .values()
        .any(|orders| orders.iter().copied().ne(0..orders.len() as u64))
    {
        return Err(invalid(
            Code::BuildInvalid,
            fixed!("fragment input order is not contiguous"),
        ));
    }
    let mut slots = BTreeSet::new();
    for slot in &fragment.slots {
        slots.insert(slot.key.clone());
        if !keys.contains(&slot.instance_key)
            || slot_key(&slot.instance_key, &slot.name) != slot.key
        {
            return Err(invalid(
                Code::BuildInvalid,
                fixed!("forged fragment slot metadata"),
            ));
        }
    }
    for instance in &fragment.instances {
        if matches!(&instance.owner, ComponentInputOwner::Instance { instance_key } if !keys.contains(instance_key))
            || instance
                .slot_key
                .as_ref()
                .is_some_and(|key| !slots.contains(key))
        {
            return Err(invalid(
                Code::BuildInvalid,
                fixed!("fragment input scope is incomplete"),
            ));
        }
    }
    for slot in &fragment.slots {
        if matches!(&slot.owner, ComponentInputOwner::Instance { instance_key } if !keys.contains(instance_key))
            || slot
                .source_slot_key
                .as_ref()
                .is_some_and(|key| !slots.contains(key))
        {
            return Err(invalid(
                Code::BuildInvalid,
                fixed!("fragment slot scope is incomplete"),
            ));
        }
    }
    acyclic(
        fragment
            .slots
            .iter()
            .map(|slot| (slot.key.as_str(), slot.source_slot_key.as_deref()))
            .collect(),
    )?;
    acyclic(
        fragment
            .instances
            .iter()
            .map(|instance| {
                (
                    instance.key.as_str(),
                    match &instance.owner {
                        ComponentInputOwner::Entry => None,
                        ComponentInputOwner::Instance { instance_key } => {
                            Some(instance_key.as_str())
                        }
                    },
                )
            })
            .collect(),
    )?;
    Ok(())
}

pub(crate) fn placements(nodes: &[Node], fragment: &Fragment) -> Result<()> {
    let mut seen = BTreeSet::new();
    collect(nodes, &mut seen, false)?;
    if fragment
        .instances
        .iter()
        .any(|instance| !seen.contains(&instance.key))
    {
        return Err(invalid(
            Code::BuildInvalid,
            fixed!("fragment instance has no ownership region"),
        ));
    }
    Ok(())
}

fn collect(nodes: &[Node], seen: &mut BTreeSet<String>, ignored: bool) -> Result<()> {
    let mut pending: Vec<_> = nodes.iter().rev().map(|node| (node, ignored)).collect();
    while let Some((node, ignored)) = pending.pop() {
        match node {
            Node::Region { region, children } => {
                if matches!(
                    region.kind,
                    RegionKind::Instance { .. } | RegionKind::Slot { .. }
                ) && ignored
                {
                    return Err(invalid(
                        Code::BuildInvalid,
                        fixed!("an ignore region cannot enclose an instance or slot boundary"),
                    ));
                }
                if let RegionKind::Instance { key, .. } = &region.kind {
                    seen.insert(key.clone());
                }
                let nested = ignored || matches!(region.kind, RegionKind::Ignore { .. });
                pending.extend(children.iter().rev().map(|node| (node, nested)));
            }
            Node::Element(element) => {
                pending.extend(element.children.iter().rev().map(|node| (node, ignored)))
            }
            _ => {}
        }
    }
    Ok(())
}

pub(crate) fn component_order(nodes: &[Node], paths: &mut Vec<String>) {
    let mut seen: BTreeSet<_> = paths.iter().cloned().collect();
    for node in tree::walk(nodes) {
        if let Node::Region { region, .. } = node
            && let RegionKind::Instance { path, .. } = &region.kind
            && seen.insert(path.clone())
        {
            paths.push(path.clone());
        }
    }
}

fn acyclic(edges: BTreeMap<&str, Option<&str>>) -> Result<()> {
    let mut complete = BTreeSet::new();
    for start in edges.keys() {
        let mut path = BTreeSet::new();
        let mut current = Some(*start);
        while let Some(key) = current.filter(|key| !complete.contains(key)) {
            if !path.insert(key) {
                return Err(invalid(
                    Code::BuildInvalid,
                    fixed!("fragment input scope contains a cycle"),
                ));
            }
            current = edges.get(key).copied().flatten();
        }
        complete.extend(path);
    }
    Ok(())
}
