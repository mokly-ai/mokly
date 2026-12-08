//! Index delivered stylesheet routes by their authored source or renderer copy.

use std::collections::{BTreeMap, BTreeSet};
use std::iter;

use mokly_css::types::ViteStylesheetFolder;
use mokly_model::routes;

use crate::delivery_inputs::{DeliveryInputs, RendererCopy};
use crate::types::ResourcePlan;
use crate::urls;

/// Resolve an emitted stylesheet href to its generated resource.
pub(crate) fn linked_resource<'a>(
    resources: &'a BTreeMap<String, ResourcePlan>,
    route: &str,
    href: &str,
) -> Option<&'a ResourcePlan> {
    let target = urls::artifact_target(route, href).ok().flatten()?;
    resources.get(&target)
}

#[derive(Default)]
pub(crate) struct StylesheetRoutes {
    pub(crate) local: BTreeMap<String, String>,
    modules: BTreeMap<String, String>,
    renderers: BTreeMap<RendererCopy, String>,
}

/// The document whose module stylesheets are linked.
pub(crate) struct ModuleDocument<'a> {
    /// The view route that each href is relative to.
    pub(crate) route: &'a str,
    /// The part of the entry.
    pub(crate) part: usize,
    /// The module that exports the entry, or its source file.
    pub(crate) module: &'a str,
    /// The component paths that the entry's markup uses.
    pub(crate) components: &'a [String],
    /// Whether the entry is a story.
    pub(crate) story: bool,
}

impl StylesheetRoutes {
    /// Index the routes of the delivered stylesheets. A root of one of the
    /// `renderers` is a renderer copy, keyed by its module and, under folder
    /// graphs, by the folder of its graph.
    pub(crate) fn registered(
        resources: &BTreeMap<String, ResourcePlan>,
        renderers: &[Option<String>],
    ) -> Self {
        let renderers: BTreeSet<_> = renderers.iter().flatten().map(String::as_str).collect();
        let mut routes = Self::default();
        for (route, resource) in resources {
            if resource.asset.is_some() {
                continue;
            }
            let root = &resource.root;
            if root.local_css {
                routes.local.insert(root.path.clone(), route.clone());
            } else if renderers.contains(root.path.as_str()) {
                let copy = RendererCopy {
                    module: root.path.clone(),
                    folder: root
                        .vite_folder
                        .as_ref()
                        .and_then(ViteStylesheetFolder::graph)
                        .map(str::to_owned),
                };
                routes.renderers.insert(copy, route.clone());
            } else {
                routes.modules.insert(root.path.clone(), route.clone());
            }
        }
        routes
    }

    /// Ordered links from the renderers, the story preview, and the entry module.
    pub(crate) fn module_links(
        &self,
        inputs: &DeliveryInputs,
        document: &ModuleDocument<'_>,
    ) -> Vec<String> {
        self.renderer_routes(inputs, document)
            .into_iter()
            .chain(
                inputs
                    .story_previews
                    .get(document.module)
                    .and_then(|preview| self.modules.get(preview)),
            )
            .chain(self.modules.get(document.module))
            .map(|css| routes::relative(document.route, css))
            .collect()
    }

    /// The renderer stylesheet of the document's own part, then, in a screen or
    /// component document, that of each other part of its React content, in
    /// configuration order. Each part links the copy that its documents link.
    fn renderer_routes(
        &self,
        inputs: &DeliveryInputs,
        document: &ModuleDocument<'_>,
    ) -> Vec<&String> {
        let links = &inputs.renderer_links;
        let content: BTreeSet<_> = if document.story {
            BTreeSet::new()
        } else {
            iter::once(document.module)
                .chain(
                    document
                        .components
                        .iter()
                        .filter_map(|path| inputs.entry_modules.get(path).map(String::as_str)),
                )
                .filter_map(|module| links.react_modules.get(module).copied())
                .filter(|part| *part != document.part)
                .collect()
        };
        let mut routes = Vec::new();
        for part in iter::once(document.part).chain(content) {
            if let Some(Some(copy)) = links.parts.get(part)
                && let Some(route) = self.renderers.get(copy)
                && !routes.contains(&route)
            {
                routes.push(route);
            }
        }
        routes
    }
}
