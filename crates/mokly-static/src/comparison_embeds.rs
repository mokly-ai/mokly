//! Collect planned routes that a before document embeds.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};
use std::iter;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_graph::types::DocumentPlan;
use mokly_graph::urls::decode_path;
use mokly_html::embeds::{self, EmbeddedDocument};
use mokly_html::tree::{Element, Node};
use mokly_html::{delivered_document, parse};
use mokly_model::{namespace, routes};

pub(crate) struct EmbeddedDocuments {
    generated: String,
    routes: BTreeSet<String>,
    unmatched_routes: BTreeSet<String>,
    retain_all: bool,
}

impl EmbeddedDocuments {
    pub(crate) fn new() -> Self {
        Self {
            generated: namespace::generated(""),
            routes: BTreeSet::new(),
            unmatched_routes: BTreeSet::new(),
            retain_all: false,
        }
    }

    pub(crate) fn contains(&self, route: &str) -> bool {
        self.retain_all || self.routes.contains(route)
    }

    pub(crate) fn require(&mut self, route: String) {
        self.routes.insert(route);
    }

    /// Keep all held documents when a generated target has no document or resource.
    pub(crate) fn check_resources(&mut self, resources: &[String]) {
        for route in resources {
            self.unmatched_routes.remove(route);
        }
        self.retain_all |= !self.unmatched_routes.is_empty();
    }

    /// Scan the markup of a copied public file.
    pub(crate) fn collect_file(
        &mut self,
        plans: &BTreeMap<String, DocumentPlan>,
        source: &str,
        bytes: &[u8],
    ) {
        delivered_document::read(source, bytes, |nodes| self.collect(plans, source, nodes));
    }

    /// Scan from the closure route and the effective base. Hosts can block authored bases.
    pub(crate) fn collect(
        &mut self,
        plans: &BTreeMap<String, DocumentPlan>,
        source: &str,
        nodes: &[Node],
    ) {
        let mut srcdocs = Vec::new();
        self.collect_tree(plans, source, Some(source), nodes, &mut srcdocs);
        while let Some((html, inherited_base)) = srcdocs.pop() {
            self.collect_tree(
                plans,
                source,
                inherited_base.as_deref(),
                &parse::html(DeliveredHtml::document(&html)),
                &mut srcdocs,
            );
        }
    }

    fn collect_tree(
        &mut self,
        plans: &BTreeMap<String, DocumentPlan>,
        source: &str,
        inherited_base: Option<&str>,
        nodes: &[Node],
        srcdocs: &mut Vec<(String, Option<String>)>,
    ) {
        let effective_base = inherited_base.and_then(|base| self.effective_base(base, nodes));
        let alternate = effective_base.as_deref().filter(|base| *base != source);
        for element in html_elements(nodes) {
            let embedded = embeds::embedded_document(&element.namespace, &element.name, &|name| {
                element.get(name)
            });
            match embedded {
                Some(EmbeddedDocument::Inline(srcdoc)) => srcdocs.push((
                    srcdoc.to_owned(),
                    effective_base.as_deref().map(str::to_owned),
                )),
                Some(EmbeddedDocument::Address(reference)) => {
                    for base in iter::once(source).chain(alternate) {
                        self.retain_target(plans, source, base, reference);
                    }
                }
                Some(EmbeddedDocument::Blank) | None => {}
            }
        }
    }

    fn effective_base<'b>(&mut self, source: &'b str, nodes: &[Node]) -> Option<Cow<'b, str>> {
        let href = html_elements(nodes)
            .filter(|element| element.name == "base")
            .find_map(|element| element.get("href"));
        match href.map(|href| resolve(source, href)) {
            None => Some(Cow::Borrowed(source)),
            Some(Address::Local(base)) => Some(Cow::Owned(base)),
            Some(Address::External) => None,
            Some(Address::Unresolved) => {
                self.retain_all = true;
                None
            }
        }
    }

    fn retain_target(
        &mut self,
        plans: &BTreeMap<String, DocumentPlan>,
        source: &str,
        base: &str,
        reference: &str,
    ) {
        let reference = trim_url(reference);
        if reference.is_empty() || (base == source && reference.starts_with('#')) {
            return;
        }
        let target = match resolve(base, reference) {
            Address::External => return,
            Address::Unresolved => {
                self.retain_all = true;
                return;
            }
            Address::Local(target) => target,
        };
        let Some(route) = target.strip_prefix(&self.generated) else {
            return;
        };
        let planned = plans
            .get_key_value(route)
            .or_else(|| plans.get_key_value(&format!("{route}/index.html")));
        if let Some((route, _)) = planned {
            self.routes.insert(route.clone());
        } else {
            self.unmatched_routes.insert(route.to_owned());
        }
    }
}

fn html_elements(nodes: &[Node]) -> impl Iterator<Item = &Element> {
    let mut pending: Vec<_> = nodes.iter().rev().collect();
    iter::from_fn(move || {
        while let Some(node) = pending.pop() {
            match node {
                Node::Element(element) if element.is_html() => {
                    if element.name != "template" {
                        pending.extend(element.children.iter().rev());
                    }
                    return Some(element);
                }
                _ => pending.extend(node.children().iter().rev()),
            }
        }
        None
    })
}

enum Address {
    External,
    Local(String),
    Unresolved,
}

/// Resolve an address in the artifact namespace. Directory bases need a filename
/// so subsequent relative references keep the directory.
fn resolve(source: &str, reference: &str) -> Address {
    let trimmed = trim_url(reference);
    let reference = if trimmed.contains(['\t', '\n', '\r']) {
        Cow::Owned(trimmed.replace(['\t', '\n', '\r'], ""))
    } else {
        Cow::Borrowed(trimmed)
    };
    if has_scheme(&reference) {
        return Address::External;
    }
    let path = reference.split(['?', '#']).next().unwrap_or_default();
    let path = if path.contains('\\') {
        Cow::Owned(path.replace('\\', "/"))
    } else {
        Cow::Borrowed(path)
    };
    if path.starts_with("//") {
        return Address::External;
    }
    let Ok(mut path) = decode_path(&path) else {
        return Address::Unresolved;
    };
    if matches!(path.rsplit('/').next(), Some("." | "..")) {
        path.push('/');
    }
    if path.ends_with('/') {
        path.push_str("index.html");
    }
    routes::resolve(source, &path).map_or(Address::Unresolved, Address::Local)
}

fn trim_url(reference: &str) -> &str {
    reference.trim_matches(|character| character <= ' ')
}

fn has_scheme(reference: &str) -> bool {
    let Some((scheme, _)) = reference.split_once(':') else {
        return false;
    };
    let mut bytes = scheme.bytes();
    bytes.next().is_some_and(|byte| byte.is_ascii_alphabetic())
        && bytes.all(|byte| byte.is_ascii_alphanumeric() || b"+.-".contains(&byte))
}
