//! Content keys follow component dependencies with explicit depth-first work records.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::html_input::AuthoredHtml;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::template_types::{SavedSlot, TagName};
use mokly_html::{parse, tree};
use mokly_model::fixed;

use crate::error::{Result, invalid};
use crate::key::{NodeKey, NodeKind, key};

enum Work {
    Enter(String),
    Finish {
        path: String,
        inputs: Vec<String>,
        children: BTreeSet<String>,
    },
}

pub(crate) fn resolve(
    path: &str,
    catalogue: &PreparedCatalogue,
    sources: &BTreeMap<String, NodeKey>,
    keys: &mut BTreeMap<String, NodeKey>,
    visiting: &mut BTreeSet<String>,
) -> Result<NodeKey> {
    let mut pending = vec![Work::Enter(path.into())];
    while let Some(work) = pending.pop() {
        match work {
            Work::Enter(path) => {
                if keys.contains_key(&path) {
                    continue;
                }
                if !visiting.insert(path.clone()) {
                    return Err(invalid(&path, fixed!("component dependency cycle")));
                }
                let entry = catalogue
                    .model
                    .entries
                    .iter()
                    .find(|entry| entry.metadata.path == path)
                    .expect("registered components have a prepared catalogue entry");
                let source = &sources[&entry.metadata.source.path];
                let mut inputs = vec![source.0.clone(), path.clone()];
                inputs.extend(
                    catalogue
                        .elements
                        .iter()
                        .filter(|(_, element)| element.path == path)
                        .map(|(name, _)| name.clone()),
                );
                let children = body(&path, catalogue).into_owned();
                let next: Vec<_> = children
                    .iter()
                    .rev()
                    .filter(|child| **child != path)
                    .cloned()
                    .collect();
                pending.push(Work::Finish {
                    path,
                    inputs,
                    children,
                });
                pending.extend(next.into_iter().map(Work::Enter));
            }
            Work::Finish {
                path,
                mut inputs,
                children,
            } => {
                for child in children.into_iter().filter(|child| child != &path) {
                    let child_key = &keys[&child];
                    inputs.push(child_key.0.clone());
                }
                let result = key(
                    NodeKind::HtmlComponent,
                    &inputs
                        .iter()
                        .map(|input| input.as_bytes())
                        .collect::<Vec<_>>(),
                );
                visiting.remove(&path);
                keys.insert(path, result);
            }
        }
    }
    Ok(keys[path].clone())
}

pub(crate) fn body<'a>(path: &str, catalogue: &'a PreparedCatalogue) -> Cow<'a, BTreeSet<String>> {
    let Some(template) = catalogue.templates.get(path) else {
        return Cow::default();
    };
    direct(
        catalogue.body_component_references(path),
        template.html(),
        catalogue,
    )
}

pub(crate) fn slot<'a>(
    variant_path: &str,
    name: &str,
    slot: &SavedSlot,
    catalogue: &'a PreparedCatalogue,
) -> Cow<'a, BTreeSet<String>> {
    direct(
        catalogue.saved_slot_component_references(variant_path, name),
        slot.html(),
        catalogue,
    )
}

/// Directly constructed catalogues can have no discovery record for a body or slot.
fn direct<'a>(
    references: Option<&'a BTreeSet<String>>,
    html: AuthoredHtml<'_>,
    catalogue: &PreparedCatalogue,
) -> Cow<'a, BTreeSet<String>> {
    if let Some(references) = references {
        return Cow::Borrowed(references);
    }
    let nodes = parse::html(html);
    Cow::Owned(
        tree::walk(&nodes)
            .filter_map(|node| match node {
                tree::Node::Element(element) => TagName::new(&element.name, true)
                    .component(|name| catalogue.elements.get(name))
                    .map(|component| component.path.clone()),
                _ => None,
            })
            .collect(),
    )
}
