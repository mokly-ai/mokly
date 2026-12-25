//! Graph-backed documents and read-time public-file confinement.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, Weak};

use mokly_catalogue::diagnostic::Warning;
use mokly_graph::types::RenderGeneration;
use mokly_model::data::Props;
use mokly_model::instance_edits::InstanceEdits;
use mokly_model::usage::CatalogueUsage;

use crate::asset_streams::{AssetRequest, AssetStreams, Capture};
use crate::assets::{File, Stylesheet};
use crate::authored_assets::AuthoredAssets;
pub use crate::authored_assets::AuthoredRequest;
use crate::backend_render::Renders;
use crate::backend_stylesheets::StylesheetSlot;
use crate::background_read::BackgroundRead;
use crate::diagnostics::{FailureText, NoFailureText};
use crate::error::{Result, ServerError};
use crate::evidence::Completion;
use crate::host_origin::HostHeaders;
use crate::probe_completion::ProbeCompletions;
use crate::public_read::PublicReader;
use crate::render_record::RenderSlot;
pub use crate::render_record::{RenderRecord, RenderState};
use crate::snapshot::Snapshot;
use crate::warnings::RenderWarnings;

/// Encoded preview data before bounded memory admission.
pub struct PreviewDocument {
    /// All paths relative to one render id.
    pub files: BTreeMap<String, File>,
    /// Preview document path inside that bundle.
    pub document: String,
    /// Rendered usage, always ready.
    pub usage: CatalogueUsage,
}

/// Graph work; HTTP runs IO outside its event loop.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = DocumentsMock))]
pub trait Documents: Send + Sync {
    /// Complete the real worker read or return only a deferred miss.
    fn background_read(&self, _route: &str) -> Result<Option<BackgroundRead>> {
        Ok(None)
    }
    /// Read a declared generated document.
    fn generated(&self, route: &str) -> Result<Option<File>>;
    /// Read a rendered stylesheet and prepare its validator.
    fn stylesheet(&self, route: &str) -> Result<Option<Stylesheet>>;
    /// Reserve shared storage with no IO before foreground worker admission.
    fn asset_request(&self, route: &str) -> Box<dyn AssetRequest>;
    /// Render one background document without copying its response bytes. Its warnings
    /// return unreported, and a failure keeps them, so the usage pass reports them in
    /// catalogue order through [`Documents::report`].
    fn background(&self, route: &str) -> Result<Vec<Warning>>;
    /// Deliver a background render's warnings to the attempt that owns this backend.
    fn report(&self, warnings: &[Warning], failed: bool);
    /// Completed usage, retained separately from evictable document trees.
    fn usage(&self, route: &str) -> Option<CatalogueUsage>;
    /// Usage from a probe refusal or recovery that can replace a published completion.
    /// Read the settled record without waiting for a render of this route.
    fn probe_usage(&self, _route: &str) -> Option<Arc<CatalogueUsage>> {
        None
    }
    /// The usage that this backend took from the replaced one, when hosted.
    fn reused_usage(&self, _route: &str) -> Option<Arc<CatalogueUsage>> {
        None
    }
    /// Whether a probe verdict changed the usage after this backend took it.
    fn reused_usage_changed(&self, _route: &str) -> bool {
        false
    }
    /// Pending probe completions, when hosted. A replacement shares them.
    fn probe_completions(&self) -> Option<&Arc<ProbeCompletions>> {
        None
    }
    /// The settled usage record of a declared document, when hosted. A replacement
    /// that reuses the usage of the view shares this record.
    fn render_record(&self, _route: &str) -> Option<Arc<RenderRecord>> {
        None
    }
    /// The render state of a declared document, absent when this backend keeps none.
    fn render_state(&self, _route: &str) -> Option<RenderState> {
        None
    }
    /// Check public membership and reserve admission for a fresh authored read.
    fn authored_request(&self, path: String) -> Option<AuthoredRequest>;
    /// Render complete edited props through the shared graph without saving the document.
    fn preview(
        &self,
        route: &str,
        props: &Props,
        instances: &InstanceEdits,
    ) -> Result<PreviewDocument>;
}

/// Native graph adapter with one document lock per declared route.
pub struct GraphDocuments {
    /// Immutable graph generation.
    pub generation: Arc<dyn RenderGeneration>,
    /// Confined working-tree reads, separate from captured source bytes.
    pub public: Arc<dyn PublicReader>,
    /// Verified-capture boundary used after foreground admission.
    pub(crate) streams: Arc<dyn AssetStreams>,
    pub(crate) warnings: Arc<dyn RenderWarnings>,
    pub(crate) slots: BTreeMap<String, Arc<RenderSlot>>,
    /// Settings for settling the newest render result of each declared document.
    pub(crate) renders: Renders,
    /// Only live requests and responses own the capture and its temporary file.
    pub(crate) asset_copies: Mutex<BTreeMap<String, Weak<Capture>>>,
    pub(crate) stylesheets: Mutex<BTreeMap<String, StylesheetSlot>>,
    authored_assets: AuthoredAssets,
}

impl GraphDocuments {
    /// Construct synchronization without starting any render.
    pub fn new(
        generation: Arc<dyn RenderGeneration>,
        public: Arc<dyn PublicReader>,
        warnings: Arc<dyn RenderWarnings>,
        streams: Arc<dyn AssetStreams>,
    ) -> Self {
        let slots = generation
            .plans()
            .keys()
            .map(|route| (route.clone(), Arc::default()))
            .collect();
        Self {
            generation,
            public,
            streams,
            warnings,
            slots,
            renders: Renders::new(Arc::new(NoFailureText), false),
            asset_copies: Mutex::new(BTreeMap::new()),
            stylesheets: Mutex::default(),
            authored_assets: AuthoredAssets::default(),
        }
    }

    /// Enable the hosted frame probe in current and temporary documents.
    pub fn with_host_origin(mut self, host_origin: Option<HostHeaders>) -> Self {
        self.renders.hosted = host_origin.is_some();
        self
    }

    /// Keep the text that the command's reporter prints for each failed render, so the
    /// build state route can list it.
    pub fn with_failure_text(mut self, text: Arc<dyn FailureText>) -> Self {
        self.renders.text = text;
        self
    }

    /// Share the probe completions of the replaced publication, and the render record of
    /// each view whose ready usage this generation reuses. Call this after
    /// [`Self::with_host_origin`], because a backend without a host origin shares nothing.
    pub fn with_replaced(mut self, previous: &Snapshot) -> Self {
        let Some(probes) = previous
            .documents
            .probe_completions()
            .filter(|_| self.renders.hosted)
        else {
            return self;
        };
        self.renders.probes = probes.clone();
        for (route, plan) in self.generation.plans() {
            if previous.completed.get(route) == Some(&Completion::Ready)
                && previous.document_keys.get(route) == Some(&plan.key.0)
                && let Some(record) = previous.documents.render_record(route)
                && let Some(slot) = RenderSlot::reusing(record)
            {
                self.slots.insert(route.clone(), Arc::new(slot));
            }
        }
        self
    }
}

impl Documents for GraphDocuments {
    fn background_read(&self, route: &str) -> Result<Option<BackgroundRead>> {
        self.read_background(route).map(Some)
    }

    fn asset_request(&self, route: &str) -> Box<dyn AssetRequest> {
        self.reserve_asset(route)
    }

    fn generated(&self, route: &str) -> Result<Option<File>> {
        self.render(route, true, |artifact| self.document_file(route, artifact))
    }
    fn stylesheet(&self, route: &str) -> Result<Option<Stylesheet>> {
        self.read_stylesheet(route)
    }
    fn background(&self, route: &str) -> Result<Vec<Warning>> {
        self.background_document(route)
    }
    fn report(&self, warnings: &[Warning], failed: bool) {
        self.warnings.report(warnings, failed);
    }
    fn usage(&self, route: &str) -> Option<CatalogueUsage> {
        self.slots.get(route)?.usage()
    }
    fn probe_usage(&self, route: &str) -> Option<Arc<CatalogueUsage>> {
        if self.renders.hosted {
            self.slots.get(route)?.probe_usage()
        } else {
            None
        }
    }
    fn reused_usage(&self, route: &str) -> Option<Arc<CatalogueUsage>> {
        self.slots.get(route)?.reused()
    }
    fn reused_usage_changed(&self, route: &str) -> bool {
        self.slots
            .get(route)
            .is_some_and(|slot| slot.reuse_changed())
    }
    fn probe_completions(&self) -> Option<&Arc<ProbeCompletions>> {
        self.renders.hosted.then_some(&self.renders.probes)
    }
    fn render_record(&self, route: &str) -> Option<Arc<RenderRecord>> {
        if self.renders.hosted {
            Some(self.slots.get(route)?.record.clone())
        } else {
            None
        }
    }
    fn render_state(&self, route: &str) -> Option<RenderState> {
        Some(self.slots.get(route)?.state())
    }
    fn authored_request(&self, path: String) -> Option<AuthoredRequest> {
        if !self.generation.contains_public_file(&path) {
            return None;
        }
        Some(self.authored_assets.reserve(path, self.public.clone()))
    }
    fn preview(
        &self,
        route: &str,
        props: &Props,
        instances: &InstanceEdits,
    ) -> Result<PreviewDocument> {
        let rendered = match self.generation.render_props(route, props, instances) {
            Ok(rendered) => rendered,
            Err(source) => {
                self.warnings.report(&source.warnings(), true);
                return Err(ServerError::Render { source });
            }
        };
        let artifact = rendered.artifact.clone();
        let result = self.preview_document(route, rendered);
        let warnings = artifact
            .document
            .as_ref()
            .map_or(&[][..], |document| document.warnings.as_slice());
        self.warnings.report(warnings, result.is_err());
        result
    }
}

#[cfg(test)]
#[path = "_tests_/backend_tests.rs"]
mod backend_tests;

#[cfg(test)]
#[path = "_tests_/warning_hook_tests.rs"]
mod warning_hook_tests;

#[cfg(test)]
#[path = "_tests_/shared_asset_failure_tests.rs"]
mod shared_asset_failure_tests;
