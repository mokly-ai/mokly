//! Logical catalogue links, portable destinations, and cross-view anchor records.

use std::cell::OnceCell;
use std::collections::BTreeMap;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::ModelEntry;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::routes;
use unicode_general_category::{GeneralCategory, get_general_category};

use crate::diagnostic_code::Code;
use crate::error;
use crate::error::{Result, invalid};
use crate::link_destination;
use crate::link_targets::{first_base, request_target};
use crate::tree::Node;

/// Final logical reference, validated against all destination views by the graph.
#[derive(Clone, Debug)]
pub struct Reference {
    /// Referring route retained for final anchor diagnostics.
    pub source_route: String,
    /// Resolved complete catalogue path.
    pub target: String,
    /// Bare Unicode HTML id, when supplied.
    pub fragment: Option<String>,
}

/// Rewrite catalogue destinations after controls have adapted.
pub fn rewrite(
    nodes: &mut [Node],
    entries: &[ModelEntry],
    source: &ModelEntry,
    route: &str,
    viewport: Viewport,
    scheme: ColorScheme,
) -> Result<Vec<Reference>> {
    let mut references = Vec::new();
    let base_target = first_base(nodes, "target");
    let context = LinkContext {
        entries,
        index: OnceCell::new(),
        source,
        route,
        viewport,
        scheme,
        base_target: base_target.as_deref(),
    };
    let active = match walk(nodes, &context, &mut references) {
        Ok(active) => active,
        Err(source) => {
            return Err(error::HtmlError::Route {
                route: route.into(),
                source: Box::new(source),
            });
        }
    };
    if active && first_base(nodes, "href").is_some() {
        return Err(invalid(
            Code::BuildInvalid,
            fixed!("a document with an activatable catalogue link cannot contain <base href>"),
        ));
    }
    Ok(references)
}

struct LinkContext<'a> {
    entries: &'a [ModelEntry],
    index: OnceCell<BTreeMap<String, &'a ModelEntry>>,
    source: &'a ModelEntry,
    route: &'a str,
    viewport: Viewport,
    scheme: ColorScheme,
    base_target: Option<&'a str>,
}

impl<'a> LinkContext<'a> {
    fn index(&self) -> &BTreeMap<String, &'a ModelEntry> {
        self.index.get_or_init(|| entry_index(self.entries))
    }
}

fn entry_index(entries: &[ModelEntry]) -> BTreeMap<String, &ModelEntry> {
    entries
        .iter()
        .map(|entry| (entry.metadata.path.to_ascii_lowercase(), entry))
        .collect()
}

/// Each canonical logical target and its generated route for these view axes.
pub fn portable_routes(
    entries: &[ModelEntry],
    viewport: Viewport,
    scheme: ColorScheme,
) -> BTreeMap<String, String> {
    let index = entry_index(entries);
    entries
        .iter()
        .filter_map(|entry| {
            let route = link_destination::route(entry, &index, viewport, scheme).ok()?;
            Some((entry.metadata.path.clone(), route))
        })
        .collect()
}

/// The folder from which the root body resolves its relative logical links.
pub fn view_link_base(entry: &ModelEntry, entries: &[ModelEntry]) -> String {
    let metadata = &entry.metadata;
    let body = metadata
        .variant_of
        .as_ref()
        .and_then(|parent| entries.iter().find(|entry| &entry.metadata.path == parent))
        .map_or(metadata, |entry| &entry.metadata);
    crate::relative_links::base(body)
}

fn walk(
    nodes: &mut [Node],
    context: &LinkContext<'_>,
    references: &mut Vec<Reference>,
) -> Result<bool> {
    let source = context.source;
    let route = context.route;
    let viewport = context.viewport;
    let scheme = context.scheme;
    let base_target = context.base_target;
    let mut active = false;
    let mut pending: Vec<_> = nodes.iter_mut().rev().collect();
    while let Some(node) = pending.pop() {
        match node {
            Node::Region { children, .. } => pending.extend(children.iter_mut().rev()),
            Node::Element(element) => {
                let location = element
                    .link_source()
                    .cloned()
                    .unwrap_or_else(|| source.metadata.source.clone());
                let result = (|| -> Result<bool> {
                    if element.get("data-mokly-link").is_some() {
                        return Err(invalid(
                            Code::BuildInvalid,
                            fixed!("data-mokly-link is reserved for Mokly"),
                        ));
                    }
                    element.take("data-mokly-target");
                    let mut destination = None;
                    for attribute in ["href", "data-nav-href"] {
                        if let Some(logical) = element
                            .get(attribute)
                            .and_then(|value| value.strip_prefix("mock:"))
                            .map(str::to_owned)
                        {
                            if attribute == "href"
                                && !((element.is_html()
                                    && matches!(element.name.as_str(), "a" | "area"))
                                    || (element.namespace == "http://www.w3.org/2000/svg"
                                        && element.name == "a"))
                            {
                                return Err(invalid(
                                    Code::BuildInvalid,
                                    MessageText::from(fixed!("logical href is not allowed on <"))
                                        .input(&element.name)
                                        .fixed(fixed!(">")),
                                ));
                            }
                            let (path, fragment) = logical
                                .split_once('#')
                                .map_or((logical.as_str(), None), |(path, fragment)| {
                                    (path, Some(fragment))
                                });
                            if fragment.is_some_and(|fragment| !valid_fragment(fragment)) {
                                return Err(invalid(
                                    Code::BuildInvalid,
                                    MessageText::from(fixed!("invalid logical fragment in mock:"))
                                        .input(&logical),
                                ));
                            }
                            let entries = context.index();
                            let path = link_destination::resolve_path(path, source, entries)?;
                            let complete = format!(
                                "{path}{}",
                                fragment.map_or(String::new(), |f| format!("#{f}"))
                            );
                            if destination.as_ref().is_some_and(|other| other != &complete) {
                                return Err(invalid(
                                    Code::BuildInvalid,
                                    fixed!("conflicting logical navigation destinations"),
                                ));
                            }
                            destination = Some(complete.clone());
                            let target =
                                entries.get(&path.to_ascii_lowercase()).ok_or_else(|| {
                                    invalid(
                                        Code::UnknownLinkTarget,
                                        link_destination::missing_target(&path),
                                    )
                                })?;
                            let target_route =
                                link_destination::route(target, entries, viewport, scheme)?;
                            let href = routes::relative_url(route, &target_route)
                                + &fragment
                                    .map_or(String::new(), |f| format!("#{}", routes::encode(f)));
                            element.set(attribute, href);
                            references.push(Reference {
                                source_route: route.into(),
                                target: path,
                                fragment: fragment.map(str::to_owned),
                            });
                            element.navigation = references.last().cloned();
                            if attribute == "href" {
                                active = true;
                                element.set("data-mokly-link", complete);
                                if let Some(target) = element.get("target").or(base_target) {
                                    let target = request_target(target)?;
                                    if let Some(target) = target {
                                        element.set("data-mokly-target", target);
                                    }
                                }
                            }
                        }
                    }
                    Ok(active)
                })();
                match result {
                    Ok(value) => active |= value,
                    Err(source) => return Err(source.at(location)),
                }
                pending.extend(element.children.iter_mut().rev());
            }
            _ => {}
        }
    }
    Ok(active)
}

/// Collect only logical destinations that remain on the final browser tree.
pub fn references(nodes: &[Node]) -> Vec<Reference> {
    let mut output = Vec::new();
    let mut pending: Vec<_> = nodes.iter().collect();
    while let Some(node) = pending.pop() {
        match node {
            Node::Element(element) => {
                if let Some(reference) = &element.navigation {
                    output.push(reference.clone());
                }
                pending.extend(element.children.iter().rev());
            }
            Node::Region { children, .. } => pending.extend(children.iter().rev()),
            _ => {}
        }
    }
    output
}

/// Logical fragment grammar, independent of CSS selector syntax.
pub fn valid_fragment(fragment: &str) -> bool {
    !fragment.is_empty()
        && fragment.chars().all(|c| {
            c.is_alphanumeric()
                || "_:.-".contains(c)
                || matches!(
                    get_general_category(c),
                    GeneralCategory::NonspacingMark
                        | GeneralCategory::SpacingMark
                        | GeneralCategory::EnclosingMark
                )
        })
}

#[cfg(test)]
#[path = "_tests_/links_tests.rs"]
mod links_tests;
