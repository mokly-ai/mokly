//! Stylesheet delivery requests, results, and the consumer PostCSS boundary.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;

use mokly_source_interface::read_evidence::ReadEvidence;

use crate::delivery_record::DeliveryRecord;
use crate::dependencies::{DirectoryDependency, PluginInput};
use crate::error::Result;

/// One authored stylesheet or JavaScript module delivery root.
#[derive(Clone, Debug)]
pub struct StylesheetRoot {
    /// Repository-relative module or CSS path.
    pub path: String,
    /// The owner of the Vite setup that transforms this root: the graph that
    /// imports it, or the owner part of a stylesheet that no graph imports. A
    /// root has none on the esbuild path and in the one graph of a catalogue
    /// with one setup. The key of a stylesheet record holds each root with its
    /// owner, so one path under two owners keeps two records.
    pub vite_folder: Option<ViteStylesheetFolder>,
    /// Direct CSS inputs in first-reachability order.
    pub stylesheets: Vec<String>,
    /// The stylesheets that earlier roots delivered, pruned at every import depth.
    pub excluded: DeliveryRecord,
    /// True for a local configured or component-declared stylesheet.
    pub local_css: bool,
    /// The repository-relative PostCSS module of the owner part of the root,
    /// which transforms its stylesheets, when that part names one.
    pub postcss: Option<String>,
}

/// The owner of the Vite setup that transforms a root, and its effect on the
/// public route.
#[derive(Clone, Debug)]
pub enum ViteStylesheetFolder {
    /// Use the setup of the graph with this name and the standard route of the root.
    Standard(String),
    /// Use the setup of the graph `graph`, and deliver this renderer copy of a later
    /// graph at the route that names `setup`.
    PrefixedRenderer {
        /// The name of the graph.
        graph: String,
        /// The setup of the graph, which the route names.
        setup: ViteRouteSetup,
    },
    /// Use the setup of the owner part at this position in the configuration order,
    /// for a stylesheet that no graph imports, and the standard route of the root.
    Part(usize),
}

impl ViteStylesheetFolder {
    /// The name of the graph whose setup transforms the root, or none for the setup
    /// of an owner part.
    pub fn graph(&self) -> Option<&str> {
        match self {
            Self::Standard(name) | Self::PrefixedRenderer { graph: name, .. } => Some(name),
            Self::Part(_) => None,
        }
    }

    /// The setup that the route of a later renderer copy names.
    pub fn route_prefix(&self) -> Option<&ViteRouteSetup> {
        match self {
            Self::Standard(_) | Self::Part(_) => None,
            Self::PrefixedRenderer { setup, .. } => Some(setup),
        }
    }
}

/// The setup of a later graph, which the route of its renderer copy names.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum ViteRouteSetup {
    /// Storybook's merged setup of this repository-relative Storybook folder.
    Storybook(String),
    /// The app setup of this repository-relative base folder, empty for the
    /// repository root.
    App(String),
}

/// Opaque resource identity; no payload is retained during stylesheet preparation.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OpaqueAsset {
    /// Logical repository-relative input path.
    pub path: String,
    /// Confined source-tree identity captured during preparation.
    pub source: PathBuf,
    /// SHA-256 of the generation's exact input bytes.
    pub digest: String,
    /// Additional physical input names that retain source protection and invalidation.
    pub aliases: Vec<String>,
}

impl OpaqueAsset {
    /// Logical and physical source input names, without duplicate asset payloads.
    pub fn input_paths(&self) -> impl Iterator<Item = &String> {
        std::iter::once(&self.path).chain(&self.aliases)
    }
}

/// Reported source of a protected stylesheet input or asset.
#[derive(Clone, Debug)]
pub struct InputOrigin {
    /// Importing stylesheet.
    pub stylesheet: String,
    /// A CSS import selected the input by package name.
    pub package_import: bool,
}

impl From<&str> for InputOrigin {
    fn from(stylesheet: &str) -> Self {
        Self {
            stylesheet: stylesheet.into(),
            package_import: false,
        }
    }
}

/// Fully prepared stylesheet bundle and private source inventory.
#[derive(Clone, Debug)]
pub struct Bundle {
    /// Exact watch candidates, mapped to physical paths by the runtime before delivery.
    pub resolution_files: BTreeSet<String>,
    /// Delivery-only file names in each physical directory where a new file can change a lookup.
    pub resolution_directories: BTreeMap<String, BTreeSet<String>>,
    /// Delivery-only admitting dependency folders for physical watch inputs.
    pub resolution_roots: BTreeMap<String, PathBuf>,
    /// Consumed-byte witnesses and explicitly incomplete late baselines.
    pub read_evidence: ReadEvidence,
    /// Route inside the generated namespace.
    pub route: String,
    /// Normalized CSS with one final LF.
    pub css: String,
    /// Logical asset paths and digest-only source identities.
    pub assets: BTreeMap<String, OpaqueAsset>,
    /// Path-scoped class exports, supplied to the sidecar before evaluation.
    pub css_modules: BTreeMap<String, BTreeMap<String, String>>,
    /// Native named CSS Module bindings, present for Vite modules.
    pub css_module_named_exports: BTreeMap<String, BTreeMap<String, String>>,
    /// The path of each stylesheet that the CSS holds, apart from its other names in
    /// `inputs`, which watches and source protection keep.
    pub delivered: BTreeSet<String>,
    /// Parsed CSS source bytes used by the graph key, keyed by logical path.
    pub inputs: BTreeMap<String, Vec<u8>>,
    /// Importing stylesheet for each protected source and asset.
    pub imported_by: BTreeMap<String, InputOrigin>,
    /// Logical aliases whose real source is repository-owned, rather than an installation.
    pub repository_aliases: BTreeSet<String>,
    /// Paths through a link by which Vite's imports reached a stylesheet.
    pub import_links: BTreeSet<String>,
    /// Digests of plugin-reported dependencies, without retained file bytes.
    pub dependency_digests: BTreeMap<String, String>,
    /// Plugin provenance for protected inputs.
    pub plugin_inputs: BTreeMap<String, PluginInput>,
    /// Directory watches, including empty matching sets.
    pub directories: Vec<DirectoryDependency>,
}

impl Bundle {
    /// The resolution files that a build reads again at its end.
    pub fn rechecked_files(&self) -> impl Iterator<Item = &String> {
        let read = |path: &&String| !self.read_evidence.only_loaded(path);
        self.resolution_files.iter().filter(read)
    }
}

/// Sidecar processing result. Dependency scanning belongs to its adapter.
#[derive(Clone, Debug)]
pub struct ProcessedCss {
    /// Read versions kept separately from watch reports and scan digests.
    pub read_evidence: ReadEvidence,
    /// Reporter provenance for each protected file or alias.
    pub plugin_inputs: BTreeMap<String, PluginInput>,
    /// Validated directory watch recipes.
    pub directories: Vec<DirectoryDependency>,
    /// Transformed CSS.
    pub text: String,
    /// Validated dependency digests for graph keys and privacy.
    pub inputs: BTreeMap<String, String>,
}

/// Consumer PostCSS seam; HTML-only catalogues use the identity implementation.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = CssProcessorMock))]
pub trait CssProcessor: Send + Sync {
    /// Process after import pruning and before CSS Modules scoping.
    fn process(&self, path: &str, source: &str, excluded: &DeliveryRecord) -> Result<ProcessedCss>;
}

/// No consumer plugins configured.
pub struct IdentityProcessor;

impl CssProcessor for IdentityProcessor {
    fn process(
        &self,
        _path: &str,
        source: &str,
        _excluded: &DeliveryRecord,
    ) -> Result<ProcessedCss> {
        Ok(ProcessedCss {
            read_evidence: ReadEvidence::default(),
            text: source.into(),
            inputs: BTreeMap::new(),
            plugin_inputs: BTreeMap::new(),
            directories: Vec::new(),
        })
    }
}

/// Object-safe stylesheet orchestration boundary.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = StylesheetBundlerMock))]
pub trait StylesheetBundler: Send + Sync {
    /// Read, transform, scope, and bundle one root without file writes.
    fn bundle(&self, root: &StylesheetRoot) -> Result<Bundle>;

    /// Settle the lookup directories that the roots of a build share, after its last root.
    /// The result holds the file names of each one that changed during the build, by its
    /// physical watch path. They replace the names that the bundles deliver.
    fn settle(&self) -> Result<BTreeMap<String, BTreeSet<String>>> {
        Ok(BTreeMap::new())
    }
}
