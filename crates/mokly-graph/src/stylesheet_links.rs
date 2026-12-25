//! The ordered stylesheet links of a document and their place in its head.

use std::collections::BTreeMap;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_html::tree;
use mokly_html::tree::Node;
use mokly_model::axes::ColorScheme;
use mokly_model::routes;

use crate::delivery_inputs::DeliveryInputs;
use crate::styles::{Matchers, external};
use crate::types::ResourcePlan;

pub(crate) struct LinkInput<'a> {
    pub(crate) matchers: &'a Matchers,
    pub(crate) config: &'a ResolvedConfig,
    /// The part of the entry, whose rules alone apply to the document.
    pub(crate) part: usize,
    pub(crate) path: &'a str,
    pub(crate) route: &'a str,
    pub(crate) scheme: ColorScheme,
    pub(crate) components: &'a [String],
    pub(crate) inputs: &'a DeliveryInputs,
    pub(crate) resources: &'a BTreeMap<String, ResourcePlan>,
}

/// Build ordered stylesheet links from the first matching rule of the entry's part.
/// A configured local value resolves from the base folder of that part, and a declared
/// value is already a repository path, resolved from the base folder of its own
/// component's part. Local values without a repository path are skipped; loading and
/// declaration validation reject them for normal inputs.
pub(crate) fn links<'a>(
    input: &LinkInput<'_>,
    module_links: impl IntoIterator<Item = &'a String>,
) -> Vec<String> {
    let LinkInput {
        matchers,
        config,
        part,
        path,
        route,
        scheme,
        components,
        inputs,
        resources,
    } = input;
    let registered = matchers.routes(inputs, resources);
    let mut links = Vec::new();
    let rule = matchers.rule(config, *part, path);
    let shared = rule.map_or(&[][..], |rule| rule.stylesheets.as_slice());
    let specific = rule
        .and_then(|rule| match scheme {
            ColorScheme::Light => rule.light_stylesheets.as_deref(),
            ColorScheme::Dark => rule.dark_stylesheets.as_deref(),
        })
        .unwrap_or_default();
    let configured = |path: &String| {
        if external(path) {
            Some(path.clone())
        } else {
            config.part_repository_path(*part, path)
        }
    };
    let configured_paths: Vec<_> = shared
        .iter()
        .chain(specific)
        .filter(|path| !path.starts_with('$'))
        .filter_map(configured)
        .collect();
    let component_paths = || {
        components
            .iter()
            .filter_map(|component| inputs.component_stylesheets.get(component))
            .flat_map(|declared| &declared.paths)
            .filter(|path| !configured_paths.contains(path))
            .cloned()
    };
    let mut ordered = Vec::new();
    let mut marker = false;
    for value in shared {
        if value == "$componentStylesheets" {
            ordered.extend(component_paths());
            marker = true;
        } else {
            ordered.extend(configured(value));
        }
    }
    if !marker {
        ordered.extend(component_paths());
    }
    ordered.extend(specific.iter().filter_map(configured));
    for path in ordered {
        let href = if external(&path) {
            path
        } else if let Some(css) = registered.local.get(&path) {
            routes::relative_url(route, css)
        } else {
            continue;
        };
        if !links.contains(&href) {
            links.push(href);
        }
    }
    for href in module_links {
        if !links.contains(href) {
            links.push(href.clone());
        }
    }
    links
}

pub(crate) fn install(nodes: &mut [Node], stylesheets: &[String]) {
    let mut pending: Vec<_> = nodes.iter_mut().rev().collect();
    while let Some(node) = pending.pop() {
        if let Node::Element(element) = node {
            if element.name == "head" {
                element.children.retain(|node| !matches!(node, Node::Element(element) if element.name == "link" && element.get("rel") == Some("stylesheet")));
                element.children.extend(stylesheets.iter().map(|href| {
                    tree::element("link", &[("rel", "stylesheet"), ("href", href)], Vec::new())
                }));
            } else {
                pending.extend(element.children.iter_mut().rev());
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/stylesheet_links_tests.rs"]
mod stylesheet_links_tests;
