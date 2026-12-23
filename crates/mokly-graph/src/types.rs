//! Render generation plans are metadata; rendered documents stay in the cache.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Weak};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_css::dependencies::DirectoryDependency;
use mokly_css::types::{OpaqueAsset, StylesheetRoot};
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::data::Props;
use mokly_model::instance_edits::InstanceEdits;
use mokly_model::usage::CatalogueUsage;

use crate::background::BackgroundRead;
use crate::cache::Artifact;
use crate::capture_window::{self, CaptureConsumer};
use crate::closure::{Closure, GeneratedResources};
use crate::collection::ComparisonCollector;
use crate::comparison_input::{ModuleImports, RetainedComparisonInput, RetainedDocumentEvidence};
use crate::comparison_proof::{ComparisonRead, ContentIdentity, DocumentProof, ProofMode};
use crate::comparison_stream::{self, ComparisonConsumer};
use crate::error::Result;
use crate::head_validation::{DocumentChecks, HeadValidation, ValidationRead};
use crate::key::NodeKey;
use crate::prefetch::PrefetchGuard;
use crate::resource_inputs::ResourceObserver;
use crate::session::Session;
use crate::stylesheet_text::KeptStylesheet;
pub use crate::transient_documents::{ComparisonDocument, TemporaryDocument};
pub use crate::validation_summary::RenderSummary;
use crate::workers::ComparisonTask;

/// A document's input key and render recipe, available before rendering.
#[derive(Clone, Debug)]
pub struct DocumentPlan {
    /// Source recipe before discovered resource bytes enter the document key.
    pub resource_key: String,
    /// Route inside the generated namespace.
    pub route: String,
    /// Document node input hash, exposed as documentKey in the entry detail files.
    pub key: NodeKey,
    /// Index in the prepared catalogue's entry list.
    pub entry: usize,
    /// Absent for pages and documents.
    pub viewport: Option<Viewport>,
    /// Effective scheme, light for an authored page.
    pub color_scheme: ColorScheme,
    /// Ordered portable stylesheet hrefs.
    pub stylesheets: Vec<String>,
}

#[derive(Clone, Debug)]
pub(crate) struct ResourcePlan {
    /// Source recipe for comparison input proofs.
    pub(crate) key: NodeKey,
    /// Delivered output identity for the shared cache and dependent documents.
    pub(crate) document_key: NodeKey,
    pub(crate) content_type: String,
    pub(crate) root: StylesheetRoot,
    pub(crate) asset: Option<OpaqueAsset>,
}

/// Private comparison inputs retained over one original generation.
#[derive(Clone)]
pub struct ComparisonCapture {
    /// Uncaptured recipes and source leases, used when a smaller budget is requested.
    pub source: Arc<dyn RenderGeneration>,
    /// Number of documents retained in the capture.
    pub views: usize,
    /// Charged payload and Rust metadata bytes.
    pub retained_bytes: usize,
    /// Compressed document and stylesheet payload bytes.
    pub encoded_bytes: usize,
}

/// Shared generation interface for Serve, comparison, and static output.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = RenderGenerationMock))]
pub trait RenderGeneration: GeneratedResources {
    /// Give static comparison a prepared session when it can read this generation directly.
    fn view_pass_session(&self) -> Option<Session>;
    /// Complete head validation before pairing, with optional caller-owned facts.
    fn validate_head(&self, _validation: &dyn HeadValidation) -> Result<RenderSummary> {
        self.render_all()
    }
    /// Read one current document without replacing the later complete link pass.
    fn validation_document(&self, route: &str) -> Result<Arc<Artifact>> {
        self.comparison_document(route)
    }
    /// Prove one closure-walk input. Unknown or failed reads are ordinary misses.
    fn validation_identity(&self, _kind: ValidationRead, _route: &str) -> Option<ContentIdentity> {
        None
    }
    /// Export the checks of this route's last checked head read for a later adoption.
    fn validation_checks(&self, _route: &str) -> Option<DocumentChecks> {
        None
    }
    /// Adopt kept checks of a proven document instead of its checked read. False declines.
    fn adopt_validation(&self, _route: &str, _checks: &DocumentChecks) -> bool {
        false
    }
    /// Prepare optional generation-owned reuse evidence without changing keys or rendering.
    fn prepare_render_reuse(&self) {}

    /// Perform the ordinary worker lookup, completing a hit or deferring its real miss.
    fn read_background(&self, _route: &str) -> Result<Option<BackgroundRead>> {
        Ok(None)
    }
    /// Return the generation's cancellation error before more view work starts.
    fn check_cancelled(&self) -> Result<()>;

    /// Reuse an existing comparison capture without stacking retained copies.
    /// Ordinary source generations return None.
    /// Wrappers that add checks must return None, not delegate: rebuilding with
    /// a smaller bound reads the capture's source and would bypass those checks.
    fn comparison_capture(&self) -> Option<ComparisonCapture>;

    /// Hash of every config, source, stylesheet, and bundle render input.
    fn generation_key(&self) -> &str;
    /// All document keys, available without any document render.
    fn plans(&self) -> &BTreeMap<String, DocumentPlan>;
    /// List routes absent from cache tiers and the prepared store, without restoration.
    fn uncached_documents(&self) -> Vec<String> {
        Vec::new()
    }
    /// Start classification-owned early renders without publishing their results.
    fn prefetch_comparison(&self) -> Result<Option<PrefetchGuard>> {
        Ok(None)
    }
    /// Validated private catalogue, including its complete source inventory.
    fn catalogue(&self) -> &PreparedCatalogue;
    /// Loaded import evidence for the working side's Changes warnings.
    fn module_imports(&self) -> Option<ModuleImports<'_>> {
        None
    }
    /// Obtain one document, using the cache or rendering an evicted node again.
    fn render(&self, route: &str) -> Result<Arc<Artifact>>;
    /// Compose comparison material before closure checks, without changing document bytes.
    fn comparison_document(&self, route: &str) -> Result<Arc<Artifact>>;
    /// Decode only retained inputs. No source IO, fallback, or failure log is allowed.
    /// Checking wrappers keep this default when forwarding would bypass their checks.
    fn retained_comparison_input(&self, _route: &str) -> Option<RetainedComparisonInput> {
        None
    }
    /// Prove retained codec input without a document restore, only when restoration cannot fail.
    /// Decline when the closure is unavailable.
    /// Checking wrappers decline this proof unless all of their checks still apply.
    fn retained_document_evidence(&self, _route: &str) -> Option<RetainedDocumentEvidence> {
        None
    }
    /// Prove every observable input of one comparison read, or decline reuse.
    /// Checking wrappers must preserve their checks or keep this default.
    fn comparison_identity(
        &self,
        _read: ComparisonRead,
        _route: &str,
        _mode: ProofMode,
    ) -> Option<ContentIdentity> {
        None
    }
    /// Obtain current proof and usage after this generation's document checks.
    /// A failed check or unknown proof declines reuse without reporting an error.
    fn comparison_document_proof(&self, route: &str) -> Option<DocumentProof> {
        let artifact = self.comparison_document(route).ok()?;
        let identity =
            self.comparison_identity(ComparisonRead::Document, route, ProofMode::Current)?;
        Some(DocumentProof {
            identity,
            usage: artifact
                .document
                .as_ref()
                .map(|document| document.usage.clone()),
        })
    }
    /// Read comparison usage, or None when the artifact has no composed document.
    /// The default preserves the document read's checks and errors.
    /// Transparent wrappers forward this read. Checking wrappers may forward when
    /// they preserve their own checks. Failed or missing usage must use their checked document read.
    fn comparison_usage(&self, route: &str) -> Result<Option<CatalogueUsage>> {
        Ok(self
            .comparison_document(route)?
            .document
            .as_ref()
            .map(|document| document.usage.clone()))
    }
    /// Worker capacity for bounded comparison preparation.
    fn comparison_parallelism(&self) -> usize {
        1
    }
    /// Maximum simultaneous capture inputs under worker and sidecar capacity.
    fn capture_parallelism(&self) -> usize {
        self.comparison_parallelism()
    }
    /// Refill completed capture slots and join all admitted work before returning.
    fn schedule_capture_window(
        &self,
        task: &dyn ComparisonTask,
        consumer: &mut dyn CaptureConsumer,
    ) {
        capture_window::sequential(task, consumer);
    }
    /// Run every indexed task once and finish before returning. Tasks own their
    /// bounded result slots, errors, and generation cancellation checks.
    fn schedule_comparison_tasks(&self, count: usize, task: &dyn ComparisonTask) {
        for index in 0..count {
            task.run(index);
        }
    }
    /// Prepare and consume in order. Stop on false and join all admitted work.
    /// The default prepares one view at a time on the calling thread.
    fn schedule_comparison_stream(
        &self,
        task: &dyn ComparisonTask,
        consumer: &mut dyn ComparisonConsumer,
    ) {
        comparison_stream::sequential(task, consumer);
    }
    /// Compose and validate one input after checking command cancellation.
    fn comparison_input(&self, route: &str) -> Result<ComparisonDocument> {
        self.check_cancelled()?;
        let artifact = {
            let span = tracing::info_span!("review.capture-document", status = "error");
            let _entered = span.enter();
            let artifact = self.comparison_document(route)?;
            span.record("status", "ok");
            artifact
        };
        let closure = {
            let span = tracing::info_span!("review.capture-closure", status = "error");
            let _entered = span.enter();
            let closure = self.closure(route)?;
            span.record("status", "ok");
            closure
        };
        Ok(ComparisonDocument { artifact, closure })
    }
    /// Read a confined resource by its public route. Missing regular targets return None.
    fn resource_bytes(&self, route: &str) -> Result<Option<Vec<u8>>>;
    /// Hash a resource with bounded memory; absent resources return None.
    fn resource_digest(&self, route: &str) -> Result<Option<String>>;
    /// Render complete validated transient props through the same document pipeline.
    /// The caller applies control overrides, and `instances` edits component instances
    /// inside the view. The result never changes catalogue state.
    fn render_props(
        &self,
        route: &str,
        props: &Props,
        instances: &InstanceEdits,
    ) -> Result<TemporaryDocument>;
    /// Obtain the referenced authored files and evidence of one document.
    fn closure(&self, route: &str) -> Result<Closure>;
    /// Render and validate every view across the worker pool.
    fn render_all(&self) -> Result<RenderSummary>;
    /// Validate the generation and consume its comparison inputs in bounded route order.
    fn collect_comparison(&self, collector: &mut dyn ComparisonCollector) -> Result<RenderSummary>;
    /// All generated stylesheet and asset routes of this generation.
    fn resource_routes(&self) -> Vec<String>;
    /// Share the compressed stylesheet and digest kept for this route.
    fn kept_stylesheet(&self, _route: &str) -> Option<KeptStylesheet> {
        None
    }
    /// Consumer PostCSS directory watches, including empty matching sets.
    fn stylesheet_directories(&self) -> &[DirectoryDependency];
    /// Exact physical CSS resolution probes, including absent candidates.
    fn stylesheet_resolution_files(&self) -> BTreeSet<String> {
        BTreeSet::new()
    }
    /// Admitting dependency folders for exact physical stylesheet watch candidates.
    fn stylesheet_resolution_roots(&self) -> BTreeMap<String, PathBuf> {
        BTreeMap::new()
    }
    /// All authored files reached by completed documents of this generation.
    fn public_files(&self) -> BTreeSet<String>;
    /// Lexical resource inputs, including targets that need repair.
    fn watch_files(&self) -> BTreeSet<String>;
    /// Register a weak resource subscriber without extending the watcher's lifetime.
    fn observe_resources(&self, observer: Weak<dyn ResourceObserver>);
    /// Check reached membership without copying the generation's complete set.
    fn contains_public_file(&self, path: &str) -> bool;
}

/// Prepare graph nodes against one source-tree generation.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = RenderGraphMock))]
pub trait RenderGraph: Send + Sync {
    /// Resolve stylesheet nodes and document input keys without rendering documents.
    fn prepare(
        &self,
        config: ResolvedConfig,
        catalogue: PreparedCatalogue,
        output: Option<&Path>,
    ) -> Result<Arc<dyn RenderGeneration>>;
}

/// Composition-root factory for graph dependencies that need resolved configuration.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = GraphFactoryMock))]
pub trait GraphFactory: Send + Sync {
    /// Construct a graph over the current source tree and injected services.
    fn create(&self, config: &ResolvedConfig) -> Result<Arc<dyn RenderGraph>>;
}
