//! Reparse composed bytes and restore only sibling regions the browser can inspect.

use crate::fragment::StyleAttribution;

use std::collections::{BTreeMap, BTreeSet};
use std::mem;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::html_input::DeliveredHtml;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::catalogue::{EntryContent, ModelEntry, SourceLocation};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::usage::CatalogueUsage;

use crate::composition::Composed;
use crate::error::Result;
use crate::links::{self, Reference};
use crate::normalized_regions::REGION_MARKER;
use crate::noscript_holders::Holder;
use crate::serialize::Serialized;
use crate::tree::{self, Element, Node, Region, RegionKind};
use crate::{normalization_annotate, normalized_plaintext, normalized_regions};
use crate::{normalized_usage, parse, regions, serialize};

pub(crate) const ATTRIBUTE: &str = "data-mokly-normalize";

/// Mark a fallback wrapper added after the annotator assigns element IDs.
pub(crate) const NOSCRIPT_WRAPPER_MARK: &str = "noscript-wrapper";

pub(crate) struct Metadata {
    pub(crate) style_owners: Option<Vec<String>>,
    pub(crate) style_attribution: Option<Vec<StyleAttribution>>,
    pub(crate) origin: Option<String>,
    pub(crate) navigation: Option<Reference>,
    pub(crate) source: Option<SourceLocation>,
    pub(crate) previous: Option<String>,
    pub(crate) parent: String,
    pub(crate) owner: Option<String>,
    /// Number of the nearest unclosed HTML noscript around the element.
    pub(crate) fallback: Option<usize>,
}

pub(crate) struct Placement {
    pub(crate) region: Region,
    pub(crate) parent: String,
    pub(crate) parent_name: String,
    pub(crate) enclosing: Option<String>,
}

#[derive(Default)]
pub(crate) struct Repair {
    pub(crate) elements: BTreeMap<String, Metadata>,
    pub(crate) regions: BTreeMap<String, Placement>,
    /// Fallback elements that an enclosing end tag closes, each with its first holder.
    pub(crate) unclosed: BTreeMap<String, usize>,
    pub(crate) holders: Vec<Holder>,
    pub(crate) moved: BTreeSet<String>,
    pub(crate) valid: BTreeSet<String>,
}

/// Repair the final adapted document before usage and comparison can consume it.
pub fn composed(
    document: &mut Composed,
    entry: &ModelEntry,
    catalogue: &PreparedCatalogue,
) -> Result<()> {
    let (tree, warnings) = reparse(mem::take(&mut document.tree), entry, catalogue);
    document.tree = tree;
    document.warnings.extend(warnings);
    if let CatalogueUsage::Ready {
        instances,
        slots,
        ranges,
    } = &mut document.usage
    {
        let mut instance_map = mem::take(instances)
            .into_iter()
            .map(|record| (record.key.clone(), record))
            .collect();
        let mut slot_map = mem::take(slots)
            .into_iter()
            .map(|record| (record.key.clone(), record))
            .collect();
        normalized_usage::rebuild(&mut document.tree, &mut instance_map, &mut slot_map)?;
        *instances = instance_map.into_values().collect();
        *slots = slot_map.into_values().collect();
        regions::validate(&document.tree)?;
        *ranges = regions::number(&mut document.tree);
    }
    document.links = links::references(&document.tree);
    Ok(())
}

/// Reparse the annotated document as a browser would, then restore its regions.
/// When the parse does not confirm a predicted plaintext or raw-text start, the retry
/// escapes all text and annotates the source again with plaintext prediction off. The
/// parser then stays out of plaintext mode, so end tags, region markers, and repair
/// identities stay available for restoration.
/// When the parser closed the element whose end tag must close a nested noscript, the next
/// parse gives that noscript a wrapper. Each choice of plaintext prediction has one such parse.
fn reparse(
    nodes: Vec<Node>,
    entry: &ModelEntry,
    catalogue: &PreparedCatalogue,
) -> (Vec<Node>, Vec<Warning>) {
    let mut plaintext = true;
    let mut wrapped = BTreeSet::new();
    let (mut parsed, mut repair) = loop {
        let mut repair = Repair::default();
        let marked = normalization_annotate::annotate_with_choices(
            nodes.clone(),
            &mut repair,
            plaintext,
            &wrapped,
        );
        let serialized = serialize::for_normalization(&marked, !plaintext);
        let mut parsed = parse::html(DeliveredHtml::document(&serialized.html));
        if plaintext && !confirmed(&parsed, &serialized) {
            plaintext = false;
            wrapped.clear();
            continue;
        }
        if let Some(start) = &serialized.plaintext {
            normalized_plaintext::close_root(&mut parsed, &repair, &start.id);
        }
        let (released, stale) = normalized_regions::release(parsed, &repair);
        if stale.is_empty() || !wrapped.is_empty() {
            break (released, repair);
        }
        wrapped = stale;
    };
    normalized_regions::classify(&parsed, &mut repair);
    parsed = normalized_regions::restore(parsed, &mut repair);
    let warnings = repair
        .moved
        .iter()
        .filter_map(|id| {
            let placement = repair.regions.get(id)?;
            let mut owner = placement;
            let path = loop {
                match &owner.region.kind {
                    RegionKind::Instance { path, .. } | RegionKind::Root { path } => break path,
                    _ => owner = repair.regions.get(owner.enclosing.as_ref()?)?,
                }
            };
            let name = catalogue
                .elements
                .iter()
                .find(|(_, element)| &element.path == path)
                .map_or(path.as_str(), |(name, _)| name.as_str());
            let subject = entry
                .metadata
                .variant_of
                .as_ref()
                .unwrap_or(&entry.metadata.path)
                .clone();
            Some(Warning {
                code: "html-foster-parented",
                subject: if matches!(entry.content, EntryContent::Component { .. }) {
                    WarningSubject::Component(subject)
                } else {
                    WarningSubject::Entry(subject)
                },
                message: MessageText::from(fixed!("component element "))
                    .input(name)
                    .fixed(fixed!(" is moved out of <"))
                    .input(&placement.parent_name)
                    .fixed(fixed!("> by HTML parsing")),
            })
        })
        .collect();
    (parsed, warnings)
}

/// Whether the parse has each plaintext and raw-text start that the serializer predicted.
fn confirmed(parsed: &[Node], serialized: &Serialized) -> bool {
    serialized.plaintext.as_ref().is_none_or(|start| {
        confirmed_plaintext(parsed, &start.id)
            && confirmed_plaintext(
                &parse::html(DeliveredHtml::document(
                    &serialized.html[..start.prefix_end],
                )),
                &start.id,
            )
    }) && confirmed_raw_text(parsed, &serialized.raw_text)
}

fn confirmed_plaintext(nodes: &[Node], id: &str) -> bool {
    tree::walk(nodes)
        .find_map(|node| match node {
            Node::Element(element) if element.get(ATTRIBUTE) == Some(id) => Some(element),
            _ => None,
        })
        .is_some_and(|element| element.is_html() && element.name == "plaintext")
}

fn confirmed_raw_text(nodes: &[Node], expected: &[serialize::RawTextStart]) -> bool {
    expected.iter().all(|raw| {
        tree::walk(nodes).any(|node| {
            matches!(
                node,
                Node::Element(element)
                    if element.get(ATTRIBUTE) == Some(raw.id.as_str())
                        && element.is_html()
                        && element.name == raw.name
            )
        })
    })
}

pub(crate) fn marker(node: &Node) -> Option<(&str, bool)> {
    let Node::Comment(text) = node else {
        return None;
    };
    let (edge, id) = text
        .strip_prefix("mokly-")?
        .strip_prefix(REGION_MARKER)?
        .strip_prefix(':')?
        .split_once(" id=\"")?;
    Some((id.split_once('"')?.0, edge == "start"))
}

/// The end marker that the serializer writes for a region.
pub(crate) fn end_marker(id: &str) -> Node {
    Node::Comment(format!("mokly-{REGION_MARKER}:end id=\"{id}\""))
}

pub(crate) fn metadata(element: &mut Element, repair: &Repair) {
    if let Some(id) = element.take(ATTRIBUTE)
        && let Some(metadata) = repair.elements.get(&id)
    {
        element.style_owners = metadata.style_owners.clone();
        element.style_attribution = metadata.style_attribution.clone();
        element.origin = metadata.origin.clone();
        element.navigation = metadata.navigation.clone();
        element.source = metadata.source.clone();
        if let Some(previous) = &metadata.previous {
            element.set(ATTRIBUTE, previous);
        }
    }
}

#[cfg(test)]
#[path = "_tests_/plaintext_validation_tests.rs"]
mod plaintext_validation_tests;

#[cfg(test)]
#[path = "_tests_/noscript_reparse_tests.rs"]
mod noscript_reparse_tests;
