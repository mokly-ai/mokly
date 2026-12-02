//! Collect planned routes that a before document embeds.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_graph::types::DocumentPlan;
use mokly_graph::urls::{decode_path, local_target};
use mokly_html::parse;
use mokly_html::tree::{self, Node};
use mokly_model::{namespace, routes};

pub(crate) struct EmbeddedDocuments<'a> {
    plans: &'a BTreeMap<String, DocumentPlan>,
    generated: String,
    routes: BTreeSet<&'a str>,
}

impl<'a> EmbeddedDocuments<'a> {
    pub(crate) fn new(plans: &'a BTreeMap<String, DocumentPlan>) -> Self {
        Self {
            plans,
            generated: namespace::generated(""),
            routes: BTreeSet::new(),
        }
    }

    pub(crate) fn contains(&self, route: &str) -> bool {
        self.routes.contains(route)
    }

    pub(crate) fn collect_html(&mut self, source: &str, bytes: &[u8]) {
        let html = String::from_utf8_lossy(bytes);
        self.collect(source, &parse::html(DeliveredHtml::document(&html)));
    }

    /// Scan refs from the route used by the closure and from the base used by the pane.
    pub(crate) fn collect(&mut self, source: &str, nodes: &[Node]) {
        let mut srcdocs = Vec::new();
        self.collect_tree(source, Some(source), nodes, &mut srcdocs);
        while let Some((html, inherited_base)) = srcdocs.pop() {
            self.collect_tree(
                source,
                inherited_base.as_deref(),
                &parse::html(DeliveredHtml::document(&html)),
                &mut srcdocs,
            );
        }
    }

    fn collect_tree(
        &mut self,
        source: &str,
        inherited_base: Option<&str>,
        nodes: &[Node],
        srcdocs: &mut Vec<(String, Option<String>)>,
    ) {
        let effective_base = inherited_base.and_then(|base| match base_href(nodes) {
            Some(href) => resolve_base(base, href).map(Cow::Owned),
            None => Some(Cow::Borrowed(base)),
        });
        let alternate = effective_base.as_deref().filter(|base| *base != source);
        for node in tree::walk(nodes) {
            let Node::Element(element) = node else {
                continue;
            };
            let attribute = match element.name.as_str() {
                "iframe" | "frame" | "embed" => "src",
                "object" => "data",
                _ => continue,
            };
            if let Some(reference) = element.get(attribute) {
                self.retain_target(source, reference);
                if let Some(base) = alternate {
                    self.retain_target(base, reference);
                }
            }
            if let Some(srcdoc) = element.get("srcdoc") {
                srcdocs.push((
                    srcdoc.to_owned(),
                    effective_base.as_deref().map(str::to_owned),
                ));
            }
        }
    }

    fn retain_target(&mut self, source: &str, reference: &str) {
        if let Ok(Some(target)) = local_target(source, reference)
            && let Some(route) = target.strip_prefix(&self.generated)
            && let Some((route, _)) = self.plans.get_key_value(route)
        {
            self.routes.insert(route.as_str());
        }
    }
}

fn base_href(nodes: &[Node]) -> Option<&str> {
    let mut pending: Vec<_> = nodes.iter().rev().collect();
    while let Some(node) = pending.pop() {
        if let Node::Element(element) = node
            && element.is_html()
        {
            if element.name == "base"
                && let Some(href) = element.get("href")
            {
                return Some(href);
            }
            if element.name == "template" {
                continue;
            }
        }
        pending.extend(node.children().iter().rev());
    }
    None
}

/// Give directory bases a filename so that the route resolver keeps their directory.
fn resolve_base(source: &str, href: &str) -> Option<String> {
    let path = href.trim_ascii().split(['?', '#']).next()?;
    let mut path = decode_path(path).ok()?;
    if matches!(path.rsplit('/').next(), Some("." | "..")) {
        path.push('/');
    }
    if path.ends_with('/') {
        path.push_str("index.html");
    }
    routes::resolve(source, &path)
}
