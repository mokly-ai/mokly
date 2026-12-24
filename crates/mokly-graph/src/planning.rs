//! Compute document input hashes before any document is rendered.

use std::collections::{BTreeMap, BTreeSet};
use std::iter;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::template_types::SavedSlot;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::EntryContent;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::routes;

use crate::error::{Result, invalid};
use crate::graph::Graph;
use crate::key::{NodeKey, NodeKind, key};
use crate::routing_records::RoutingRecords;
use crate::stylesheet_routes::{ModuleDocument, linked_resource};
use crate::types::{DocumentPlan, ResourcePlan};
use crate::workers::check_cancelled;
use crate::{
    component_keys, planning_resources, resource_digests, routing_inputs, styles, stylesheet_links,
};

#[tracing::instrument(name = "graph.prepare.documents", skip_all, err)]
pub(crate) fn documents(
    graph: &Graph,
    config: &ResolvedConfig,
    catalogue: &PreparedCatalogue,
    config_key: &NodeKey,
    resources: &BTreeMap<String, ResourcePlan>,
    matchers: &styles::Matchers,
    reload: &str,
) -> Result<BTreeMap<String, DocumentPlan>> {
    let tree = graph.tree.as_ref();
    let delivery = &graph.inputs;
    let public =
        planning_resources::Resources::prepare(config, catalogue, tree, graph.workers.as_ref())?;
    let mut sources = BTreeMap::new();
    for entry in &catalogue.model.entries {
        check_cancelled(graph.workers.as_ref())?;
        let path = &entry.metadata.source.path;
        if sources.contains_key(path) {
            continue;
        }
        let digest = match tree.digest(&config.repo_root.join(path)) {
            Ok(digest) => digest,
            Err(_) => {
                return Err(invalid(
                    path,
                    MessageText::from(fixed!("could not read entry source ")).input(path),
                ));
            }
        };
        let identity = format!("{path}:{digest}");
        sources.insert(
            path.clone(),
            key(NodeKind::EntrySource, &[identity.as_bytes()]),
        );
    }
    let mut component_keys = BTreeMap::new();
    for component in catalogue.elements.values() {
        check_cancelled(graph.workers.as_ref())?;
        component_keys::resolve(
            &component.path,
            catalogue,
            &sources,
            &mut component_keys,
            &mut BTreeSet::new(),
        )?;
    }
    let routing_records = RoutingRecords::new(catalogue);
    let mut output = BTreeMap::new();
    for (index, entry) in catalogue.model.entries.iter().enumerate() {
        check_cancelled(graph.workers.as_ref())?;
        if !matches!(entry.content, EntryContent::UseCase { .. })
            && entry.metadata.path.split('/').next().is_some_and(|first| {
                first.eq_ignore_ascii_case("styles") || first.eq_ignore_ascii_case("assets")
            })
        {
            return Err(invalid(
                &entry.metadata.path,
                fixed!("styles and assets are reserved document namespaces"),
            ));
        }
        let views: Vec<_> = match &entry.content {
            EntryContent::Screen { visual, .. } | EntryContent::Component { visual, .. } => {
                [Viewport::Mobile, Viewport::Desktop]
                    .into_iter()
                    .flat_map(|viewport| {
                        visual
                            .color_schemes
                            .iter()
                            .map(move |scheme| (Some(viewport), *scheme))
                    })
                    .collect()
            }
            EntryContent::Document { color_schemes, .. } => {
                color_schemes.iter().map(|scheme| (None, *scheme)).collect()
            }
            EntryContent::Page => vec![(None, ColorScheme::Light)],
            EntryContent::UseCase { .. } => Vec::new(),
        };
        let parent = entry
            .metadata
            .variant_of
            .as_ref()
            .unwrap_or(&entry.metadata.path);
        let mut components = components(&entry.metadata.path, catalogue);
        if matches!(entry.content, EntryContent::Component { .. }) {
            components.insert(parent.clone());
        }
        let routing = routing_inputs::key(entry, &components, catalogue, &routing_records);
        let component_paths: Vec<_> = components.iter().cloned().collect();
        let module = delivery
            .entry_modules
            .get(parent)
            .map_or(entry.metadata.source.path.as_str(), String::as_str);
        let story = matches!(
            entry.content,
            EntryContent::Component {
                from_stories: true,
                ..
            }
        );
        let part = config.part_index_for_root(entry.metadata.root_index);
        for (viewport, scheme) in views {
            let route = viewport.map_or_else(
                || routes::document(&entry.metadata.path, scheme),
                |viewport| routes::view(&entry.metadata.path, viewport, scheme),
            );
            let links = if viewport.is_some() {
                let module_links = matchers.routes(delivery, resources).module_links(
                    delivery,
                    &ModuleDocument {
                        route: &route,
                        part,
                        module,
                        components: &component_paths,
                        story,
                    },
                );
                stylesheet_links::links(
                    &stylesheet_links::LinkInput {
                        matchers,
                        config,
                        part,
                        path: &entry.metadata.path,
                        route: &route,
                        scheme,
                        components: &component_paths,
                        inputs: delivery,
                        resources,
                    },
                    &module_links,
                )
            } else {
                Vec::new()
            };
            let mut inputs = vec![
                config_key.0.clone(),
                routing.0.clone(),
                sources[&entry.metadata.source.path].0.clone(),
                entry.metadata.path.clone(),
                format!("{viewport:?}/{scheme:?}"),
            ];
            if !reload.is_empty() {
                inputs.push(reload.into());
            }
            if !matches!(entry.content, EntryContent::Document { .. })
                && let Some(keys) = &delivery.render_keys
            {
                let definitions: BTreeSet<_> = iter::once(parent)
                    .chain(&components)
                    .filter(|path| !catalogue.templates.contains_key(*path))
                    .map(|path| {
                        keys.definition(&catalogue.javascript.entries, path)
                            .0
                            .clone()
                    })
                    .collect();
                inputs.extend(definitions);
            }
            inputs.extend(
                components
                    .iter()
                    .filter_map(|path| component_keys.get(path).map(|key| key.0.clone())),
            );
            let encoded = serde_json::to_vec(entry)
                .expect("catalogue entries contain only JSON values and string keys");
            let mut recipe: Vec<_> = inputs.iter().map(|input| input.as_bytes()).collect();
            recipe.push(&encoded);
            let resource_key = key(NodeKind::Document, &recipe).0;
            for (path, digest) in public.inputs(catalogue, entry, &route, &components) {
                inputs.push(format!("{path}:{digest}"));
            }
            for link in &links {
                if let Some(resource) = linked_resource(resources, &route, link) {
                    inputs.push(resource.document_key.0.clone());
                }
            }

            let mut borrowed: Vec<_> = inputs.iter().map(|input| input.as_bytes()).collect();
            borrowed.push(&encoded);
            let observed: Vec<_> = delivery
                .resources
                .paths(&resource_key)
                .iter()
                .filter_map(|(path, baseline)| {
                    let value = resource_digests::confined(tree, &config.repo_root, path);
                    (value != *baseline)
                        .then(|| format!("{path}:{}", value.as_deref().unwrap_or("unavailable")))
                })
                .collect();
            borrowed.extend(observed.iter().map(|value| value.as_bytes()));
            let document_key = key(NodeKind::Document, &borrowed);
            output.insert(
                route.clone(),
                DocumentPlan {
                    resource_key,
                    route,
                    key: document_key,
                    entry: index,
                    viewport,
                    color_scheme: scheme,
                    stylesheets: links,
                },
            );
        }
    }
    Ok(output)
}

pub(crate) fn components(path: &str, catalogue: &PreparedCatalogue) -> BTreeSet<String> {
    let mut found = BTreeSet::new();
    let mut stack = vec![path.to_owned()];
    while let Some(path) = stack.pop() {
        let parent = catalogue
            .model
            .entries
            .iter()
            .find(|entry| entry.metadata.path == path)
            .and_then(|entry| entry.metadata.variant_of.as_ref())
            .unwrap_or(&path);
        let bodies = catalogue
            .templates
            .get(parent)
            .map(|template| template.html())
            .into_iter()
            .chain(
                catalogue
                    .slot_fragments
                    .get(&path)
                    .into_iter()
                    .flat_map(|slots| slots.values().map(SavedSlot::html)),
            );
        for body in bodies {
            for component in component_keys::direct(body, catalogue) {
                if found.insert(component.clone()) {
                    stack.push(component);
                }
            }
        }
    }
    found
}
