//! Typed result payloads and diagnostic records.

use crate::vite_recipe::StorybookLinks;
use std::collections::BTreeMap;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::bundle_outcomes::CacheOutcome;
use crate::compiled::CompiledGeneration;
use crate::postcss_evidence::Evidence;
use crate::render_records::{CollectedStyle, MarkerDraft};
use crate::resolution_plan::ResolutionPlan;
use crate::usage::{InstanceDraft, SlotDraft};
use crate::vite_env::ViteEnvInput;

/// Package version reported during hello.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[ts(rename = "HelloResult")]
pub struct Hello {
    /// Exact sidecar npm package version.
    pub version: String,
}

/// A module's ordered import edges.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct Module {
    /// Digest of the bytes that the bundler actually consumed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub digest: Option<String>,
    /// This module used the asset-default loader.
    #[serde(
        default,
        rename = "importedAsset",
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub imported_asset: Option<bool>,
    /// Repository-relative source path.
    pub path: String,
    /// Resolved logical paths in metafile record order on the esbuild path.
    /// Vite lists static imports and re-exports first, then dynamic imports.
    /// Vite keeps source order within each group.
    pub imports: Vec<String>,
    /// The stylesheets that this module imports for a value, with a Vite query such as
    /// `?raw`, and the files that Vite reads into the value. `imports` names a
    /// stylesheet only when another import applies its CSS.
    #[serde(
        default,
        rename = "valueImports",
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub value_imports: Option<Vec<String>>,
    /// Each name by which a template import of this module, such as `./l/z.js`, reaches a file
    /// at another path through a link, with the logical path of the file.
    #[serde(
        default,
        rename = "linkedNames",
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub linked_names: Option<Vec<(String, String)>>,
    /// A bundled import reached this module by package name.
    #[serde(
        default,
        rename = "packageImport",
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub package_import: Option<bool>,
}

/// An unevaluated bundle's module graph.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[ts(rename = "BundleResult")]
pub struct Bundle {
    /// Optional native plan paired with this compilation's reuse evidence.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub plan: Option<Arc<ResolutionPlan>>,
    /// Used repository dependency directories whose importer lookup is not mapped.
    #[serde(
        default,
        rename = "unmappedDependencyDirectories",
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub unmapped_dependency_directories: Option<Vec<String>>,
    /// Pool-owned lifetime epoch; never crosses the wire.
    #[serde(skip)]
    #[ts(skip)]
    pub epoch: u64,
    /// The replying worker had already described this generation before the new epoch.
    #[serde(skip)]
    #[ts(skip)]
    pub already_described: bool,
    /// Pool-owned cache classification; never crosses the wire.
    #[serde(skip)]
    #[ts(skip)]
    pub cache: Option<CacheOutcome>,
    /// Immutable code for restoration and evaluation-only reuse.
    pub compiled: Arc<CompiledGeneration>,
    /// Content-addressed bundle id.
    pub generation: String,
    /// Complete module graph.
    pub modules: Arc<Vec<Module>>,
    /// Whether the sidecar answered from an earlier compilation, so this request compiled nothing.
    pub reused: bool,
    /// The file state of each file that the compile or the reuse proof read, by its logical
    /// name, taken before the read.
    #[serde(
        default,
        rename = "readStates",
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub read_states: Option<BTreeMap<String, String>>,
}

/// Rendered fragment and its declared resources.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "RenderResult")]
pub struct Render {
    /// Rendered HTML fragment.
    pub html: String,
    /// CSS rules in first-appearance order.
    pub styles: Vec<CollectedStyle>,
    /// Authenticated operations and physical enclosing markers.
    pub markers: Vec<MarkerDraft>,
    /// Repository-relative non-CSS public resource seeds.
    pub resources: Vec<String>,
    /// Instance placements for core validation and usage construction.
    pub instances: Vec<InstanceDraft>,
    /// Supplied slots and their physical placements.
    pub slots: Vec<SlotDraft>,
    /// The repository files that Node loaded for the modules of this render, with the digest of
    /// the bytes that it loaded. A base takes a head render only when its files are equal.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, String>>")]
    pub repository_loads: BTreeMap<String, String>,
}

/// A story fragment or a failure in the story's own work.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(untagged)]
#[ts(rename = "RenderStoryResult")]
pub enum StoryRender {
    /// Successful markup and render evidence.
    Rendered(Render),
    /// A story failure that leaves the sidecar generation usable.
    #[serde(rename_all = "camelCase")]
    Failed {
        /// Stories file and named export, including for a parent view.
        story_id: String,
        /// The Storybook display name.
        name: String,
        /// The message with filesystem paths in logical source space.
        reason: String,
        /// The repository files of this render, as a successful one gives them.
        #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
        #[ts(optional, as = "Option<BTreeMap<String, String>>")]
        repository_loads: BTreeMap<String, String>,
    },
}

/// Complete page document; the core applies the document safety rules.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "PageResult")]
pub struct Page {
    /// Complete synchronous page HTML.
    pub html: String,
    /// Declared public resource seeds.
    pub resources: Vec<String>,
    /// The repository files of this render, as a fragment gives them.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, String>>")]
    pub repository_loads: BTreeMap<String, String>,
}

/// Inline stylesheet and file evidence from one Vite transform.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "ViteCssResult")]
pub struct ViteCss {
    /// Transformed CSS, before Mokly's asset rewriting and delivery.
    pub text: String,
    /// Vite's default map from local class names to scoped names.
    pub class_map: BTreeMap<String, String>,
    /// Named bindings in Vite's stylesheet module.
    pub named_exports: BTreeMap<String, String>,
    /// Digest of the selected stylesheet bytes.
    pub source_digest: String,
    /// Files reached by this transform, including files read by `composes`.
    pub dependencies: BTreeMap<String, Option<String>>,
    /// Logical importers of dependencies that the resolver read without a report.
    pub imported_by: BTreeMap<String, String>,
    /// The paths through a symbolic link by which the imports of this transform reached a
    /// dependency, and each path to which those links lead.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub import_links: Vec<String>,
    /// Setup and resolution inputs, including missing watch candidates.
    pub metadata_inputs: BTreeMap<String, Option<String>>,
    /// The state at the end of the request of each file that changed while it ran and that Vite
    /// or a plugin can keep in memory, such as a workspace layout file.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, Option<String>>>")]
    pub changed_layouts: BTreeMap<String, Option<String>>,
    /// The file names in each directory where a new file can change a lookup.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, Vec<String>>>")]
    pub metadata_directories: BTreeMap<String, Vec<String>>,
    /// The Storybook folder candidates and the directories they select. A request that names a graph gets only the folder of that graph.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, Option<String>>>")]
    pub storybook_setups: BTreeMap<String, Option<String>>,
    /// The links that each of these candidates passes, with their written targets. A broken one also gives, with none, the first path that must become a directory.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, StorybookLinks>>")]
    pub storybook_links: BTreeMap<String, StorybookLinks>,
    /// Dotenv paths used for reuse validation, with their logical identity.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub env_inputs: Option<Vec<ViteEnvInput>>,
}

/// PostCSS dependency kind used by the watcher.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum DependencyKind {
    /// One source file.
    File,
    /// A directory dependency.
    Directory,
}

/// How a file entered the PostCSS dependency inventory.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "kebab-case")]
#[ts(rename = "PostcssDependencySource")]
pub enum DependencySource {
    /// A PostCSS bundle included this file through an import.
    BundledImport,
    /// A PostCSS bundle included this file through a package-name import.
    BundledPackageImport,
    /// The worker loaded this module outside the bundle.
    Node,
    /// Mokly's synchronous require loaded this module by package name.
    NodePackageRequire,
    /// A plugin reported this exact file.
    Plugin,
}

/// A file or directory reported by consumer PostCSS.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub struct Dependency {
    /// Dependency kind.
    pub kind: DependencyKind,
    /// Source path.
    pub path: String,
    /// Load or report evidence for the warning check, when available.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub source: Option<DependencySource>,
    /// Plugin name used in dependency diagnostics.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub plugin: Option<String>,
    /// Directory-relative matching pattern, absent for an explicit file.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub glob: Option<String>,
}

/// Consumer PostCSS result.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[ts(rename = "CssResult")]
pub struct Css {
    /// Context read witnesses, independent of plugin dependency declarations.
    #[serde(default, rename = "readEvidence")]
    pub read_evidence: Evidence,
    /// Used repository dependency directories whose importer lookup is not mapped.
    #[serde(
        default,
        rename = "unmappedDependencyDirectories",
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub unmapped_dependency_directories: Option<Vec<String>>,
    /// Transformed stylesheet text.
    pub text: String,
    /// Watch dependencies.
    pub dependencies: Vec<Dependency>,
}
