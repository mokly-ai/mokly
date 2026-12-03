//! Index delivered stylesheet routes by their authored source or renderer folder.

use std::collections::{BTreeMap, BTreeSet};
use std::iter;

use mokly_model::routes;

use crate::delivery_inputs::DeliveryInputs;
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
    renderers: BTreeMap<String, String>,
    standard_renderer: Option<String>,
}

impl StylesheetRoutes {
    pub(crate) fn registered(
        resources: &BTreeMap<String, ResourcePlan>,
        renderer: Option<&str>,
    ) -> Self {
        let mut routes = Self::default();
        for (route, resource) in resources {
            if resource.asset.is_some() {
                continue;
            }
            let root = &resource.root;
            if root.local_css {
                routes.local.insert(root.path.clone(), route.clone());
                continue;
            }
            if Some(root.path.as_str()) == renderer {
                if let Some(folder) = &root.vite_folder {
                    routes.renderers.insert(folder.path().into(), route.clone());
                    if folder.route_prefix().is_none() {
                        routes.standard_renderer = Some(route.clone());
                    }
                    continue;
                }
                routes.standard_renderer = Some(route.clone());
            }
            routes.modules.insert(root.path.clone(), route.clone());
        }
        routes
    }

    /// Ordered links from the renderer, story preview, and entry modules.
    pub(crate) fn module_links(
        &self,
        inputs: &DeliveryInputs,
        route: &str,
        module: &str,
        components: &[String],
        story: bool,
    ) -> Vec<String> {
        self.renderer_routes(inputs, module, components, story)
            .into_iter()
            .chain(
                inputs
                    .story_previews
                    .get(module)
                    .and_then(|preview| self.modules.get(preview)),
            )
            .chain(self.modules.get(module))
            .map(|css| routes::relative(route, css))
            .collect()
    }

    fn renderer_routes(
        &self,
        inputs: &DeliveryInputs,
        module: &str,
        components: &[String],
        story: bool,
    ) -> Vec<&String> {
        let Some(folders) = &inputs.renderer_folders else {
            return self.standard_renderer.iter().collect();
        };
        if story {
            return Vec::new();
        }
        let selected: BTreeSet<_> = iter::once(module)
            .chain(
                components
                    .iter()
                    .filter_map(|path| inputs.entry_modules.get(path).map(String::as_str)),
            )
            .filter_map(|module| folders.by_module.get(module))
            .collect();
        if selected.is_empty() {
            return self.standard_renderer.iter().collect();
        }
        folders
            .order
            .iter()
            .filter(|folder| selected.contains(folder))
            .filter_map(|folder| self.renderers.get(folder))
            .collect()
    }
}
