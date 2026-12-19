//! Relative catalogue links use the body definition's base, including through slots.

use std::collections::BTreeMap;

use mokly_model::catalogue::{EntryMetadata, ModelEntry};
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::paths::is_entry_path;
use mokly_model::routes;
use mokly_model::usage::ComponentInputOwner;

use crate::diagnostic_code::Code;
use crate::error::{Result, invalid};
use crate::fragment::Fragment;
use crate::tree::{Element, Node, RegionKind};

pub(crate) fn base(metadata: &EntryMetadata) -> String {
    if metadata.is_index {
        metadata.path.clone()
    } else {
        metadata
            .path
            .rsplit_once('/')
            .map_or("", |(path, _)| path)
            .into()
    }
}

pub(crate) fn destination(path: &str, base: &str) -> Result<String> {
    rebased(path, base)
        .filter(|path| is_entry_path(path))
        .ok_or_else(|| {
            invalid(
                Code::HtmlAttribute,
                MessageText::from(fixed!("invalid logical destination \""))
                    .escaped_input(path, Escape::Debug)
                    .fixed(fixed!("\"")),
            )
        })
}

pub(crate) fn rebased(path: &str, base: &str) -> Option<String> {
    if path.starts_with("./") || path.starts_with("../") {
        routes::resolve(format!("{base}/index.html").trim_start_matches('/'), path)
    } else {
        Some(path.into())
    }
}

pub(crate) fn element(element: &mut Element, base: &str) -> Result<()> {
    for attribute in &mut element.attributes {
        let Some(logical) = logical_value(&attribute.name, &attribute.value) else {
            continue;
        };
        if attribute.name == "to" {
            attribute.value = destination(logical, base)?;
        } else {
            let (path, fragment) = logical
                .split_once('#')
                .map_or((logical, None), |(path, fragment)| (path, Some(fragment)));
            attribute.value = format!(
                "mock:{}{}",
                destination(path, base)?,
                fragment.map_or(String::new(), |fragment| format!("#{fragment}"))
            );
        }
    }
    Ok(())
}

/// The logical destination in an HTML link attribute, before rebasing.
pub(crate) fn logical_value<'a>(name: &str, value: &'a str) -> Option<&'a str> {
    match name {
        "href" | "data-nav-href" => value.strip_prefix("mock:"),
        "to" => Some(value),
        _ => None,
    }
}

pub(crate) fn fragment(
    nodes: &mut [Node],
    root: &str,
    fragment: &Fragment,
    entries: &[ModelEntry],
) -> Result<()> {
    let bases: BTreeMap<_, _> = entries
        .iter()
        .filter(|entry| entry.metadata.variant_of.is_none())
        .map(|entry| (entry.metadata.path.as_str(), base(&entry.metadata)))
        .collect();
    let owners: BTreeMap<_, _> = fragment
        .instances
        .iter()
        .map(|instance| (instance.key.as_str(), instance.component_id.as_str()))
        .collect();
    walk(nodes, root, root, &bases, &owners)
}

fn walk(
    nodes: &mut [Node],
    current: &str,
    root: &str,
    bases: &BTreeMap<&str, String>,
    owners: &BTreeMap<&str, &str>,
) -> Result<()> {
    let mut pending: Vec<_> = nodes.iter_mut().rev().map(|node| (node, current)).collect();
    while let Some((node, current)) = pending.pop() {
        match node {
            Node::Element(node) => {
                element(node, current)?;
                pending.extend(node.children.iter_mut().rev().map(|child| (child, current)));
            }
            Node::Region { region, children } => {
                let scope = match &region.kind {
                    RegionKind::Instance { path, .. } | RegionKind::Root { path } => {
                        bases.get(path.as_str()).map_or(current, String::as_str)
                    }
                    RegionKind::Slot {
                        owner: ComponentInputOwner::Entry,
                        ..
                    } => root,
                    RegionKind::Slot {
                        owner: ComponentInputOwner::Instance { instance_key },
                        ..
                    } => owners
                        .get(instance_key.as_str())
                        .and_then(|path| bases.get(path))
                        .map_or(current, String::as_str),
                    _ => current,
                };
                pending.extend(children.iter_mut().rev().map(|child| (child, scope)));
            }
            _ => {}
        }
    }
    Ok(())
}
