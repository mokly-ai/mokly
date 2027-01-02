//! Document composition over the prepared catalogue and injected render boundaries.

use std::collections::{BTreeMap, BTreeSet};
use std::mem;
use std::sync::Arc;

use mokly_catalogue::diagnostic::{STORY_RENDER_FAILED, Warning};
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::instance_edits::InstanceEdits;
use mokly_model::routes;
use mokly_model::usage::{CatalogueUsage, ComponentInstanceRecord, ComponentSlotRecord};

use crate::compose_start::Start;
use crate::context::Context;
use crate::error::Result;
use crate::expansion::Expansion;
use crate::fragment::{FragmentRenderer, OwnedStyle};
use crate::prepared_root::PreparedRoot;
use crate::tree::Node;
use crate::{
    assembly, component_root, error, links, raw_markers, regions, root_inputs, source_locations,
    story_failure,
};

/// One effective document view. Pages ignore the axes.
pub struct ComposeRequest<'a> {
    /// Private prepared catalogue for this generation.
    pub catalogue: &'a PreparedCatalogue,
    /// Current entry or flattened variant.
    pub entry: &'a ModelEntry,
    /// Effective viewport.
    pub viewport: Viewport,
    /// Effective appearance.
    pub color_scheme: ColorScheme,
    /// Ordered stylesheet hrefs, relative to this document.
    pub stylesheets: Vec<String>,
    /// Temporary prop edits of instances in this view, absent for a saved view.
    pub instance_edits: Option<&'a InstanceEdits>,
}

/// Complete composed tree and its private render evidence.
#[derive(Clone, Debug)]
pub struct Composed {
    /// Tree with resolved ownership and ignore annotations.
    pub tree: Vec<Node>,
    /// Logical input and physical placement records.
    pub usage: CatalogueUsage,
    /// Warnings never enter the document bytes.
    pub warnings: Vec<Warning>,
    /// Declared public resource seeds.
    pub resources: Vec<String>,
    /// Components in first-render order, including empty renders.
    pub components: Vec<String>,
    /// Logical references retained for final cross-view anchor checks.
    pub links: Vec<links::Reference>,
    /// Repository files that Node loaded for the fragments, with the digest of their bytes.
    /// They are no part of the document, and only a base compares them.
    pub repository_loads: BTreeMap<String, String>,
}

impl Composed {
    /// The warning that identifies a saved story error document, including after reuse.
    pub fn story_render_failure(&self) -> Option<&Warning> {
        self.warnings
            .iter()
            .find(|warning| warning.code == STORY_RENDER_FAILED)
    }
}

/// Non-pure composition boundary: JavaScript fragments are injected.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ComposerMock))]
pub trait Composer: Send + Sync {
    /// Whether immutable entry metadata permits root preparation, without rendering.
    /// This does not inspect cache state or available handoff capacity.
    fn can_prepare_root(&self, _catalogue: &PreparedCatalogue, _entry: &ModelEntry) -> bool {
        false
    }
    /// Prepare one eligible root exactly once without building its tree.
    fn prepare_root(&self, _request: &ComposeRequest<'_>) -> Result<Option<PreparedRoot>> {
        Ok(None)
    }
    /// Consume the exact prepared root. A custom composer never creates one.
    fn compose_prepared(
        &self,
        _request: &ComposeRequest<'_>,
        _prepared: PreparedRoot,
    ) -> Result<Composed> {
        Err(error::InternalError::PreparedRootUnsupported.into())
    }
    /// Record supported store-served inputs without composing or rendering them.
    fn record_served(&self, _request: &ComposeRequest<'_>) {}
    /// Compose a screen, component, or authored page with no file writes.
    fn compose(&self, request: &ComposeRequest<'_>) -> Result<Composed>;
}

/// Core HTML renderer; no sidecar starts unless its fragment boundary needs one.
pub struct HtmlComposer {
    /// Memoized JavaScript fragment provider.
    pub fragments: Arc<dyn FragmentRenderer>,
}

pub(crate) struct Engine<'a> {
    pub(crate) invocation_sites: BTreeMap<String, String>,
    pub(crate) placed_slots: BTreeSet<String>,
    pub(crate) request: &'a ComposeRequest<'a>,
    pub(crate) fragments: &'a dyn FragmentRenderer,
    pub(crate) instances: BTreeMap<String, ComponentInstanceRecord>,
    pub(crate) slots: BTreeMap<String, ComponentSlotRecord>,
    pub(crate) orders: BTreeMap<String, u64>,
    pub(crate) components: Vec<String>,
    pub(crate) warnings: Vec<Warning>,
    pub(crate) resources: Vec<String>,
    pub(crate) styles: Vec<OwnedStyle>,
    pub(crate) stack: Vec<String>,
    pub(crate) ignore_ids: BTreeSet<String>,
    pub(crate) slot_cache: BTreeMap<(String, bool), Vec<Node>>,
    pub(crate) repository_loads: BTreeMap<String, String>,
}

impl Composer for HtmlComposer {
    fn can_prepare_root(&self, catalogue: &PreparedCatalogue, entry: &ModelEntry) -> bool {
        Start::eligible(catalogue, entry)
    }
    fn record_served(&self, request: &ComposeRequest<'_>) {
        if let Ok(Some(request)) = root_inputs::stored_request(request) {
            self.fragments.record_served(&request);
        }
    }
    fn compose(&self, request: &ComposeRequest<'_>) -> Result<Composed> {
        self.compose_root(request, None)
    }
    fn prepare_root(&self, request: &ComposeRequest<'_>) -> Result<Option<PreparedRoot>> {
        PreparedRoot::prepare(request, self.fragments.as_ref())
    }
    fn compose_prepared(
        &self,
        request: &ComposeRequest<'_>,
        prepared: PreparedRoot,
    ) -> Result<Composed> {
        self.compose_root(request, Some(prepared))
    }
}

impl HtmlComposer {
    fn compose_root(
        &self,
        request: &ComposeRequest<'_>,
        prepared: Option<PreparedRoot>,
    ) -> Result<Composed> {
        let mut engine = Engine {
            invocation_sites: BTreeMap::new(),
            placed_slots: BTreeSet::new(),
            request,
            fragments: self.fragments.as_ref(),
            instances: BTreeMap::new(),
            slots: BTreeMap::new(),
            orders: BTreeMap::new(),
            components: Vec::new(),
            warnings: Vec::new(),
            resources: Vec::new(),
            styles: Vec::new(),
            stack: Vec::new(),
            ignore_ids: BTreeSet::new(),
            slot_cache: BTreeMap::new(),
            repository_loads: BTreeMap::new(),
        };
        let result = (|| -> Result<Composed> {
            let entry = request.entry;
            let (start, fragment) = match prepared {
                Some(prepared) => (prepared.start, Some((prepared.request, prepared.result))),
                None => (Start::new(request)?, None),
            };
            let Start {
                parent,
                kind,
                context,
            } = start;
            let mut tree = if let Some(template) = request.catalogue.templates.get(&parent) {
                let nodes = source_locations::template(template)?;
                engine.nodes(nodes, &context)?
            } else {
                let fragment = match fragment {
                    Some((request, result)) => (request, result?),
                    None => engine.javascript_fragment(&parent, kind, &context)?,
                };
                if let Some(failure) = fragment.1.story_failure.as_deref() {
                    let composed = story_failure::compose(request, &parent, failure)?;
                    return Ok(Composed {
                        repository_loads: fragment.1.repository_loads,
                        ..composed
                    });
                }
                let expansion =
                    engine.javascript_expansion(&parent, Arc::new(context), fragment)?;
                engine.expand(expansion)?
            };
            if matches!(entry.content, EntryContent::Component { .. }) {
                engine.components.insert(0, parent.clone());
                tree = component_root::attach(tree, &parent)?;
            }
            if matches!(entry.content, EntryContent::Page) {
                assembly::append_styles(&mut tree, &engine.styles);
            }
            if !matches!(entry.content, EntryContent::Page) {
                tree = assembly::document(
                    &entry.metadata.title,
                    request.color_scheme,
                    &engine.styles,
                    &request.stylesheets,
                    tree,
                );
            }
            let route = if matches!(entry.content, EntryContent::Page) {
                routes::document(&entry.metadata.path, request.color_scheme)
            } else {
                routes::view(&entry.metadata.path, request.viewport, request.color_scheme)
            };
            raw_markers::warnings(&tree, &route, &mut engine.warnings);
            regions::validate(&tree)?;
            let ranges = regions::number(&mut tree);
            tracing::debug!(
                entry = entry.metadata.path,
                instances = engine.instances.len(),
                "HTML composed"
            );
            Ok(Composed {
                tree,
                usage: CatalogueUsage::Ready {
                    instances: mem::take(&mut engine.instances).into_values().collect(),
                    slots: mem::take(&mut engine.slots).into_values().collect(),
                    ranges,
                },
                warnings: mem::take(&mut engine.warnings),
                resources: mem::take(&mut engine.resources),
                components: mem::take(&mut engine.components),
                links: Vec::new(),
                repository_loads: mem::take(&mut engine.repository_loads),
            })
        })();
        match result {
            Ok(composed) => Ok(composed),
            Err(source) => Err(error::HtmlError::Attempt {
                source: Box::new(source),
                warnings: engine.warnings,
                repository_loads: engine.repository_loads,
            }),
        }
    }
}

impl Engine<'_> {
    pub(crate) fn nodes(&mut self, nodes: Vec<Node>, context: &Context) -> Result<Vec<Node>> {
        self.expand(Expansion::native(nodes, Arc::new(context.clone())))
    }
}
