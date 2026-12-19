//! Hash only reachable routing records, with conservative coverage for opaque fragments.

use std::collections::BTreeSet;

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_html::template_routes::{self, TemplateRoutes};
use mokly_model::catalogue::ModelEntry;
use mokly_model::routes;
use pulldown_cmark::{Event, Parser, Tag};

use crate::key::NodeKey;
use crate::routing_records::RoutingRecords;

pub(crate) fn key(
    entry: &ModelEntry,
    components: &BTreeSet<String>,
    catalogue: &PreparedCatalogue,
    records: &mut RoutingRecords<'_>,
) -> NodeKey {
    let TemplateRoutes {
        mut targets,
        opaque,
    } = template_routes::inputs(catalogue, entry, components);
    let parent = entry
        .metadata
        .variant_of
        .as_ref()
        .unwrap_or(&entry.metadata.path);
    if let Some(body) = catalogue.documents.get(&entry.metadata.path) {
        for event in Parser::new(body) {
            if let Event::Start(Tag::Link { dest_url, .. } | Tag::Image { dest_url, .. }) = event {
                if let Some(logical) = dest_url.strip_prefix("mock:") {
                    target(logical, parent, catalogue, &mut targets);
                } else if let Some(path) = routes::resolve(&entry.metadata.source.path, &dest_url)
                    && let Some(document) = catalogue.model.entries.iter().find(|candidate| {
                        candidate.metadata.source.path == path.split('#').next().unwrap_or(&path)
                    })
                {
                    targets.insert(document.metadata.path.clone());
                }
            }
        }
    }
    records.key(targets, opaque)
}

fn target(
    value: &str,
    source: &str,
    catalogue: &PreparedCatalogue,
    targets: &mut BTreeSet<String>,
) {
    let value = value.split('#').next().unwrap_or(value);
    let metadata = catalogue
        .model
        .entries
        .iter()
        .find(|entry| entry.metadata.path == source);
    let base = metadata.map_or("", |entry| {
        if entry.metadata.is_index {
            entry.metadata.path.as_str()
        } else {
            entry
                .metadata
                .path
                .rsplit_once('/')
                .map_or("", |(base, _)| base)
        }
    });
    let path = if value.starts_with("./") || value.starts_with("../") {
        routes::resolve(format!("{base}/index.html").trim_start_matches('/'), value)
    } else {
        Some(value.into())
    };
    if let Some(path) = path {
        targets.insert(path);
    }
}

#[cfg(test)]
#[path = "_tests_/routing_tests.rs"]
mod routing_tests;
