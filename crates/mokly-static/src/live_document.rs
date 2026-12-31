//! The inert live map and form policy shared by static and Serve documents.

use std::collections::BTreeMap;
use std::sync::OnceLock;

use mokly_catalogue::render_sources::{JavaScriptCatalogue, RenderMethod};
use mokly_graph::types::DocumentPlan;
use mokly_html::links;
use mokly_html::tree::{self, Node};
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::{namespace, routes};
use mokly_sidecar::bindings::EntryBinding;
use mokly_sidecar::live_bundle::LiveRenderData;
use mokly_sidecar::methods;
use serde::Serialize;

use crate::error::{InternalError, Result};

pub(crate) const MAP_ATTRIBUTE: Fixed = fixed!("data-mokly-live-map");
const MAP_LIMIT: usize = 262_144;
const DIRECTORY: &str = "mokly.live";

/// The path of a browser compile file relative to the catalogue origin's root.
pub fn file_path(name: &str) -> String {
    namespace::generated(&format!("{DIRECTORY}/{name}"))
}

/// A bounded version 1 map, ready to place in a document's head.
pub struct LiveMap(String);

/// The browser module lookup and runtime selection for a saved definition.
pub struct LiveDefinition<'a> {
    /// The handle that the browser compile maps to its module.
    pub handle: &'a str,
    variant: Option<&'a str>,
}

impl<'a> LiveDefinition<'a> {
    /// Resolve JavaScript views only. A story variant uses its parent's module.
    pub fn resolve(entry: &'a ModelEntry, javascript: &'a JavaScriptCatalogue) -> Option<Self> {
        let metadata = &entry.metadata;
        let source = javascript.entries.get(&metadata.path)?;
        if source.method == RenderMethod::Page {
            return None;
        }
        let (handle, variant) = match metadata.variant_of.as_deref() {
            Some(parent) if source.method == RenderMethod::Story => (
                javascript.entries.get(parent)?.handle.as_str(),
                Some(source.handle.rsplit_once('#')?.1),
            ),
            Some(parent) => (
                source.handle.as_str(),
                metadata.path.strip_prefix(parent)?.strip_prefix('/'),
            ),
            None => (source.handle.as_str(), None),
        };
        Some(Self { handle, variant })
    }
}

#[derive(Serialize)]
struct Map {
    version: u8,
    module: String,
    data: LiveRenderData,
}

type Routes = BTreeMap<(Viewport, ColorScheme), BTreeMap<String, String>>;

/// Portable link destinations shared by every live view of a generation.
#[derive(Default)]
pub struct LiveDocuments {
    routes: OnceLock<Routes>,
}

impl LiveDocuments {
    /// Write the saved view inputs for the named browser module. An oversized
    /// map, a page, and a view without viewport axes return no map.
    pub fn map(
        &self,
        entries: &[ModelEntry],
        plan: &DocumentPlan,
        definition: &LiveDefinition<'_>,
        module: &str,
    ) -> Result<Option<LiveMap>> {
        let entry = &entries[plan.entry];
        let viewport = match plan.viewport {
            Some(Viewport::Mobile) => "mobile",
            Some(Viewport::Desktop) => "desktop",
            None => return Ok(None),
        };
        let props = match &entry.content {
            EntryContent::Screen { visual, .. } | EntryContent::Component { visual, .. } => {
                visual.props.clone()
            }
            _ => return Ok(None),
        };
        let metadata = &entry.metadata;
        let map = Map {
            version: 1,
            module: format!("/{}", file_path(module)),
            data: LiveRenderData {
                entry: EntryBinding {
                    path: metadata.path.clone(),
                    title: metadata.title.clone(),
                },
                props,
                viewport: viewport.into(),
                color_scheme: match plan.color_scheme {
                    ColorScheme::Light => methods::ColorScheme::Light,
                    ColorScheme::Dark => methods::ColorScheme::Dark,
                },
                variant: definition.variant.map(str::to_owned),
                link_base: links::view_link_base(entry, entries),
                links: self.links(entries, plan),
            },
        };
        match serde_json::to_string(&map) {
            Ok(text) => Ok((text.len() <= MAP_LIMIT).then_some(LiveMap(text))),
            Err(source) => Err(InternalError::LiveMap {
                route: plan.route.clone(),
                source,
            }
            .into()),
        }
    }

    fn links(&self, entries: &[ModelEntry], plan: &DocumentPlan) -> BTreeMap<String, String> {
        let routes = self.routes.get_or_init(|| {
            [Viewport::Mobile, Viewport::Desktop]
                .into_iter()
                .flat_map(|viewport| {
                    [ColorScheme::Light, ColorScheme::Dark]
                        .into_iter()
                        .map(move |scheme| {
                            (
                                (viewport, scheme),
                                links::portable_routes(entries, viewport, scheme),
                            )
                        })
                })
                .collect()
        });
        plan.viewport
            .and_then(|viewport| routes.get(&(viewport, plan.color_scheme)))
            .into_iter()
            .flatten()
            .map(|(path, target)| (path.clone(), routes::relative_url(&plan.route, target)))
            .collect()
    }
}

impl LiveMap {
    pub(crate) fn nodes(self) -> [Node; 2] {
        [
            tree::element(
                "meta",
                &[
                    ("http-equiv", "Content-Security-Policy"),
                    ("content", "form-action 'none'"),
                ],
                Vec::new(),
            ),
            tree::element(
                "template",
                &[(MAP_ATTRIBUTE.as_str(), "")],
                vec![Node::Text(self.0)],
            ),
        ]
    }
}
