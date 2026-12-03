//! Validate current-only public navigation and exact variant placement. An
//! entry node holds only its own variants; a folder's own page is its first child.

use std::collections::{BTreeMap, BTreeSet};

use crate::paths::{is_entry_path, is_path_segment};
use crate::public_index::{CatalogueNode, CatalogueReadModel};
use crate::public_validation::{entries, invalid};
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;

pub(crate) fn validate(index: &CatalogueReadModel) -> Result<(), ReadError> {
    let entries: BTreeSet<_> = entries(index)
        .iter()
        .map(|entry| entry.path.as_str())
        .collect();
    let variants: BTreeMap<_, _> = index
        .screens
        .iter()
        .filter_map(|entry| {
            entry
                .variant_of
                .as_deref()
                .map(|parent| (entry.entry.path.as_str(), parent))
        })
        .chain(index.components.iter().filter_map(|entry| {
            entry
                .variant_of
                .as_deref()
                .map(|parent| (entry.entry.path.as_str(), parent))
        }))
        .collect();
    let mut seen = BTreeSet::new();
    let mut folders = BTreeSet::new();
    order(index.tree_order.as_deref())?;
    walk(
        &index.tree,
        "",
        &entries,
        &variants,
        &mut seen,
        &mut folders,
        None,
    )?;
    if seen != entries {
        return Err(invalid(ContractViolation::TreeEntries));
    }
    Ok(())
}

fn walk<'a>(
    nodes: &'a [CatalogueNode],
    parent: &str,
    entries: &BTreeSet<&'a str>,
    variants: &BTreeMap<&'a str, &'a str>,
    seen: &mut BTreeSet<&'a str>,
    folders: &mut BTreeSet<&'a str>,
    own_index: Option<&str>,
) -> Result<(), ReadError> {
    let mut pending: Vec<_> = nodes
        .iter()
        .enumerate()
        .rev()
        .map(|(position, node)| (position, node, parent, own_index, false))
        .collect();
    while let Some((position, node, parent, own_index, in_entry)) = pending.pop() {
        if in_entry
            && !matches!(node, CatalogueNode::Entry { path, .. }
                if variants.get(path.as_str()) == Some(&parent))
        {
            return Err(invalid(ContractViolation::TreeVariant));
        }
        match node {
            CatalogueNode::Folder {
                path,
                title,
                index,
                order: authored,
                children,
                ..
            } => {
                if !is_entry_path(path)
                    || title.trim().is_empty()
                    || children.is_empty()
                    || !folders.insert(path)
                    || !direct(path, parent)
                    || entries.contains(path.as_str()) && index.as_deref() != Some(path)
                {
                    return Err(invalid(ContractViolation::TreeFolder));
                }
                order(authored.as_deref())?;
                if index.as_ref().is_some_and(|index| {
                    index != path
                        || !matches!(children.first(),
                        Some(CatalogueNode::Entry { path, .. }) if path == index)
                }) {
                    return Err(invalid(ContractViolation::TreeIndex));
                }
                pending.extend(children.iter().enumerate().rev().map(|(position, child)| {
                    (position, child, path.as_str(), index.as_deref(), false)
                }));
            }
            CatalogueNode::Entry { path, children } => {
                if !entries.contains(path.as_str())
                    || !seen.insert(path)
                    || !(direct(path, parent) || position == 0 && own_index == Some(path))
                {
                    return Err(invalid(ContractViolation::TreeEntry));
                }
                if let Some(variant_parent) = variants.get(path.as_str())
                    && (*variant_parent != parent || children.is_some())
                {
                    return Err(invalid(ContractViolation::TreeVariant));
                }
                if let Some(children) = children {
                    if children.is_empty() {
                        return Err(invalid(ContractViolation::EmptyChildren));
                    }
                    pending.extend(
                        children
                            .iter()
                            .enumerate()
                            .rev()
                            .map(|(position, child)| (position, child, path.as_str(), None, true)),
                    );
                }
            }
        }
    }
    Ok(())
}

fn direct(path: &str, parent: &str) -> bool {
    path.rsplit_once('/')
        .map_or(parent.is_empty(), |(prefix, _)| prefix == parent)
}

fn order(items: Option<&[String]>) -> Result<(), ReadError> {
    let mut seen = BTreeSet::new();
    if items
        .into_iter()
        .flatten()
        .any(|item| !seen.insert(item) || (item != "..." && !is_path_segment(item)))
    {
        return Err(invalid(ContractViolation::TreeOrder));
    }
    Ok(())
}
