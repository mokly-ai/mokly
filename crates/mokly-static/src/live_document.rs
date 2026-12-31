//! The inert live map and form policy shared by static and Serve documents.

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
use crate::live_links::LinkTableKind;

pub(crate) const MAP_ATTRIBUTE: Fixed = fixed!("data-mokly-live-map");
const MAP_LIMIT: usize = 262_144;
/// The browser file directory inside the generated namespace.
pub const DIRECTORY: &str = "mokly.live";

/// The path of a browser compile file relative to the catalogue origin's root.
pub fn file_path(name: &str) -> String {
    namespace::generated(&format!("{DIRECTORY}/{name}"))
}

/// A bounded version 1 map, ready to place in a document's head.
#[derive(Clone)]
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

/// Write the saved inputs of a view with the named browser module. A page,
/// a view without viewport axes, or an oversized map returns no map.
pub fn map(
    entries: &[ModelEntry],
    plan: &DocumentPlan,
    definition: &LiveDefinition<'_>,
    module: &str,
) -> Result<Option<LiveMap>> {
    let entry = &entries[plan.entry];
    let Some(viewport) = plan.viewport else {
        return Ok(None);
    };
    let props = match &entry.content {
        EntryContent::Screen { visual, .. } | EntryContent::Component { visual, .. } => {
            visual.props.clone()
        }
        _ => return Ok(None),
    };
    let metadata = &entry.metadata;
    let table = LinkTableKind(viewport, plan.color_scheme);
    let map = Map {
        version: 1,
        module: format!("/{}", file_path(module)),
        data: LiveRenderData {
            entry: EntryBinding {
                path: metadata.path.clone(),
                title: metadata.title.clone(),
            },
            props,
            viewport: match viewport {
                Viewport::Mobile => "mobile",
                Viewport::Desktop => "desktop",
            }
            .into(),
            color_scheme: match plan.color_scheme {
                ColorScheme::Light => methods::ColorScheme::Light,
                ColorScheme::Dark => methods::ColorScheme::Dark,
            },
            variant: definition.variant.map(str::to_owned),
            link_base: links::view_link_base(entry, entries),
            link_table: routes::relative_url(
                &namespace::generated(&plan.route),
                &file_path(table.name()),
            ),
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
