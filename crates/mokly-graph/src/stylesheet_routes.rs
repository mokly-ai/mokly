//! Index delivered stylesheet routes by their authored source or renderer folder.

use std::collections::BTreeMap;

use crate::delivery_inputs::DeliveryInputs;
use crate::types::ResourcePlan;

#[derive(Default)]
pub(crate) struct StylesheetRoutes {
    pub(crate) local: BTreeMap<String, String>,
    pub(crate) modules: BTreeMap<String, String>,
    renderers: BTreeMap<String, String>,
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
            } else if Some(root.path.as_str()) == renderer
                && let Some(folder) = &root.vite_folder
            {
                routes.renderers.insert(folder.path().into(), route.clone());
            } else {
                routes.modules.insert(root.path.clone(), route.clone());
            }
        }
        routes
    }

    pub(crate) fn renderer(
        &self,
        inputs: &DeliveryInputs,
        entry: &str,
        renderer: Option<&str>,
    ) -> Option<&String> {
        match &inputs.renderer_folders {
            Some(folders) => self.renderers.get(folders.get(entry)?),
            None => self.modules.get(renderer?),
        }
    }
}
