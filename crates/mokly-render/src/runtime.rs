//! Shared runtime dependencies injected by the executable composition root.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, Weak};

use mokly_catalogue::config::normalize;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_compare::ancestor_roots;
use mokly_css::reference_cache::{MemoryReferenceCache, ReferenceCache};
use mokly_graph::cache::RenderCache;
use mokly_graph::delivery_inputs::STYLE_REFERENCE_BYTES;
use mokly_graph::document_store::DocumentStore;
use mokly_graph::public_inputs::{ClosureInputs, MemoryClosureInputs};
use mokly_graph::render_inputs::RenderKeys;
use mokly_graph::resource_inputs::{MemoryResourceInputs, ResourceInputs};
use mokly_graph::types::RenderGeneration;
use mokly_graph::workers::RenderWorkers;
use mokly_sidecar::methods::BundleCapture;
use mokly_sidecar::pool::SidecarPool;
use mokly_source_interface::read_states::ReadStates;
use mokly_source_interface::tree::SourceTree;

use crate::bundle::BundleState;
pub use crate::bundle_repairs::BundleRepairs;
use crate::dependency_usage::{DependencyUsage, UsedDependencies};
use crate::edit_plans::Records;
use crate::leases::{BundleLeases, ContextLease, PreparedLease};
use crate::physical_inputs::PhysicalInputs;
use crate::postcss_cache::CssCache;
use crate::side;
use crate::side::{BaseSide, SideInputs};
use crate::storybook_links::FolderLinks;
use crate::stylesheet_store::StylesheetCache;
use crate::vite_base_env::WorkingEnvInputs;

static CONTEXT_SEQUENCE: AtomicU64 = AtomicU64::new(0);

type ViteInventory = Option<(PathBuf, Weak<dyn RenderGeneration>)>;

/// Definition and graph factories share one sidecar pool and one fragment cache.
#[derive(Clone)]
pub struct Runtime {
    /// Optional Serve store shared by working and historical generations.
    pub document_store: Option<Arc<dyn DocumentStore>>,
    /// Working or historical source reader.
    pub tree: Arc<dyn SourceTree>,
    pub(crate) inventory_tree: Arc<dyn SourceTree>,
    /// Physical reader for the selected installed third-party dependencies.
    pub dependency_tree: Arc<dyn SourceTree>,
    /// Filesystem reader for physical compilation evidence outside the side tree.
    pub physical_inputs: Arc<dyn PhysicalInputs>,
    /// Lazily started Node processes.
    pub pool: Arc<dyn SidecarPool>,
    /// Per-request evidence policy; Serve selects edit mode after its first publication.
    pub bundle_capture: BundleCapture,
    /// When set, each `bundle` request of this runtime asks the sidecar to end its idle esbuild
    /// service; see docs/protocol/mokly-sidecar-kept-context.md#idle-service-end for the rule and
    /// its limits. Build and publish set it, and `for_base` keeps it.
    pub end_service: bool,
    /// Shared byte-bounded render cache.
    pub cache: Arc<dyn RenderCache>,
    /// Worker scheduler supplied by the composition root.
    pub workers: Arc<dyn RenderWorkers>,
    /// Current Mokly package version.
    pub version: String,
    /// Base-side leases, absent for a working-tree generation.
    pub base: Option<Arc<BaseSide>>,
    /// Ancestor dependency directories used by the working generation.
    pub dependency_usage: Arc<dyn DependencyUsage>,
    /// Inline style reference scans shared by every generation of this runtime and of each
    /// base runtime that `for_base` makes from it.
    pub(crate) style_references: Arc<dyn ReferenceCache>,
    pub(crate) resources: Arc<dyn ResourceInputs>,
    pub(crate) closures: Arc<dyn ClosureInputs>,
    pub(crate) prepared: Arc<Mutex<BTreeMap<String, Weak<PreparedLease>>>>,
    /// Weak Serve head contexts, including those retained after local record loss.
    pub(crate) contexts: Arc<Mutex<Vec<Weak<ContextLease>>>>,
    pub(crate) styles: Arc<Mutex<StylesheetCache>>,
    /// None marks an original head. Some marks a base, including an empty or expired source.
    pub(crate) head_styles: Option<Weak<Mutex<StylesheetCache>>>,
    /// The number of this base in the process, or zero for a head.
    pub(crate) base_number: u64,
    /// `for_base` made this base runtime from a Serve head.
    pub(crate) from_serve_head: bool,
    pub(crate) watch_stylesheets: bool,
    /// The links of the Storybook folders that a watched Vite side follows.
    pub(crate) folder_links: Option<Arc<FolderLinks>>,
    /// The file states of one Serve preparation, which its watch compares with the disk.
    pub(crate) read_states: Option<Arc<ReadStates>>,
    /// Where one Serve preparation keeps the files of its good bundle for a later failure.
    pub(crate) bundle_repairs: Option<BundleRepairs>,
    /// Serialize description attempts across runtime clones.
    pub(crate) describing: Arc<Mutex<()>>,
    pub(crate) css: Arc<Mutex<CssCache>>,
    pub(crate) bundles: Arc<Mutex<BTreeMap<String, Weak<BundleState>>>>,
    /// Installed class maps of live generations, shared by runtime clones.
    pub(crate) bundle_leases: Arc<BundleLeases>,
    /// The layout files that the last Vite requests of this side changed. None without rebuilds.
    pub(crate) changed_layouts: Option<Arc<crate::changed_layouts::ChangedLayouts>>,
    pub(crate) edit_plans: Option<Arc<Mutex<Records>>>,
    pub(crate) render_keys: Option<Arc<Mutex<Weak<RenderKeys>>>>,
    pub(crate) vite_base_env: Option<Arc<WorkingEnvInputs>>,
    pub(crate) vite_inventory: Arc<Mutex<ViteInventory>>,
}

impl Runtime {
    /// Enable persistent documents only at the Serve composition root.
    pub fn with_document_store(mut self, store: Arc<dyn DocumentStore>) -> Self {
        self.document_store = Some(store);
        self
    }

    /// Enable physical watch mapping of stylesheet and module inputs for the working side of
    /// Serve.
    pub fn with_stylesheet_watching(mut self) -> Self {
        if self.base.is_none() {
            self.watch_stylesheets = true;
            self.folder_links = Some(Arc::new(FolderLinks::new(self.physical_inputs.clone())));
        }
        self
    }

    /// Keep captured plans and weak render-key lookup for one Serve head.
    pub fn with_serve_edit_plans(mut self) -> Self {
        if self.base.is_none() && self.head_styles.is_none() {
            self.edit_plans
                .get_or_insert_with(|| Arc::new(Mutex::new(Records::default())));
            self.render_keys
                .get_or_insert_with(|| Arc::new(Mutex::new(Weak::new())));
        }
        self
    }

    /// Clone the factories over one attempt's source snapshot and shared runtime caches.
    pub fn with_tree(&self, tree: Arc<dyn SourceTree>) -> Self {
        let mut runtime = self.clone();
        runtime.tree = tree;
        runtime
    }

    /// The warning of a base that does not use its own dependencies.
    pub fn base_warning(&self) -> Option<Warning> {
        let warning = self.base.as_ref()?.dependencies.warning.as_ref()?;
        Some(Warning {
            code: warning.code(),
            subject: WarningSubject::Configuration(warning.configuration.as_str().into()),
            message: warning.message(),
        })
    }

    /// Assemble runtime services without starting a sidecar or reading sources.
    #[expect(
        clippy::too_many_arguments,
        reason = "source trees and physical reuse evidence have separate injectable read boundaries"
    )]
    pub fn new(
        tree: Arc<dyn SourceTree>,
        dependency_tree: Arc<dyn SourceTree>,
        physical_inputs: Arc<dyn PhysicalInputs>,
        pool: Arc<dyn SidecarPool>,
        cache: Arc<dyn RenderCache>,
        workers: Arc<dyn RenderWorkers>,
        version: String,
        base: Option<Arc<BaseSide>>,
    ) -> Self {
        Self::assemble(
            tree,
            dependency_tree,
            physical_inputs,
            pool,
            cache,
            workers,
            version,
            base,
            Arc::new(MemoryReferenceCache::new(STYLE_REFERENCE_BYTES)),
        )
    }

    /// Every field of a runtime, so that each constructor passes the style memo.
    #[expect(
        clippy::too_many_arguments,
        reason = "each constructor passes the shared services and the style memo explicitly"
    )]
    pub(crate) fn assemble(
        tree: Arc<dyn SourceTree>,
        dependency_tree: Arc<dyn SourceTree>,
        physical_inputs: Arc<dyn PhysicalInputs>,
        pool: Arc<dyn SidecarPool>,
        cache: Arc<dyn RenderCache>,
        workers: Arc<dyn RenderWorkers>,
        version: String,
        base: Option<Arc<BaseSide>>,
        style_references: Arc<dyn ReferenceCache>,
    ) -> Self {
        Self {
            document_store: None,
            inventory_tree: tree.clone(),
            tree,
            dependency_tree,
            physical_inputs,
            pool,
            bundle_capture: BundleCapture::Full,
            end_service: false,
            cache,
            workers,
            version,
            watch_stylesheets: false,
            folder_links: None,
            read_states: None,
            bundle_repairs: None,
            head_styles: base.as_ref().map(|_| Weak::new()),
            base_number: 0,
            from_serve_head: false,
            base,
            dependency_usage: Arc::new(UsedDependencies::default()),
            style_references,
            resources: Arc::new(MemoryResourceInputs::default()),
            closures: Arc::new(MemoryClosureInputs::default()),
            prepared: Arc::new(Mutex::new(BTreeMap::new())),
            contexts: Arc::new(Mutex::new(Vec::new())),
            styles: Arc::new(Mutex::new(StylesheetCache::default())),
            describing: Arc::new(Mutex::new(())),
            css: Arc::new(Mutex::new(CssCache::default())),
            bundles: Arc::new(Mutex::new(BTreeMap::new())),
            bundle_leases: Arc::default(),
            changed_layouts: None,
            edit_plans: None,
            render_keys: None,
            vite_base_env: None,
            vite_inventory: Arc::default(),
        }
    }

    pub(crate) fn side(&self, config: &ResolvedConfig) -> SideInputs {
        let mut side = side::inputs(
            config,
            self.base.as_ref(),
            CONTEXT_SEQUENCE.fetch_add(1, Ordering::Relaxed),
        );
        side.vite_inputs = crate::bundle_inputs::vite_setup(self, config);
        let mut roots = Vec::new();
        let ancestors = ancestor_roots::directories(&side.configuration_directory);
        for (original, root) in side.dependency_roots.into_iter().enumerate() {
            let root = normalize(&root);
            let authored = side
                .module_resolution
                .dependency_root
                .as_ref()
                .and_then(|repository| root.strip_prefix(repository).ok())
                .map(|path| path.to_string_lossy().replace('\\', "/"))
                .or_else(|| {
                    ancestors.get(original).map(|directory| {
                        PathBuf::from(directory)
                            .join("node_modules")
                            .to_string_lossy()
                            .replace('\\', "/")
                    })
                });
            let root = match self.dependency_tree.project(&root) {
                Ok(Some(node)) => node.identity,
                _ => root,
            };
            let index = roots
                .iter()
                .position(|candidate| candidate == &root)
                .unwrap_or(roots.len());
            if index == roots.len() {
                roots.push(root);
            }
            if let Some(authored) = authored {
                side.dependency_aliases
                    .insert(authored, ancestor_roots::logical(index));
            }
        }
        side.dependency_roots = roots;
        side
    }
}

#[cfg(test)]
#[path = "_tests_/runtime_tests.rs"]
mod runtime_tests;

#[cfg(test)]
#[path = "_tests_/bundle_reuse_support.rs"]
mod bundle_reuse_support;

#[cfg(test)]
#[path = "_tests_/bundle_reuse_tests.rs"]
mod bundle_reuse_tests;

#[cfg(test)]
#[path = "_tests_/bundle_folder_reuse_tests.rs"]
mod bundle_folder_reuse_tests;
