//! Private JavaScript recipes retained after catalogue identity resolution.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Debug;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_model::fixed::Fixed;
use mokly_model::prop_schema::Primitive;
use serde_json::Number;

use crate::diagnostic::Issue;
use crate::template_imports::TemplateFolder;

/// Keeps a provider generation alive while catalogue or graph users retain it.
pub trait GenerationLease: Debug + Send + Sync {}

/// One immutable bundle, evaluated only after the core installs CSS Modules.
#[derive(Clone, Debug, Default)]
pub struct JavaScriptGeneration {
    /// Stable captured toolchain and extra metadata for optional persistent documents.
    pub persistence_identity: Option<String>,
    /// Provider-owned lifetime, released after the final graph or request.
    pub lease: Option<Arc<dyn GenerationLease>>,
    /// Side-specific bundle identity.
    pub id: String,
    /// The side without a folder: `head`, or the commit of a base.
    pub side: String,
    /// Digest of the compiled program without a physical folder, or none when the compile has
    /// no complete evidence. The bundle fingerprint is then the whole-bundle key.
    pub program_digest: Option<String>,
    /// Digest of the complete CSS Modules table.
    pub class_maps_digest: String,
    /// Consumer stylesheet context retained for the graph preparation.
    pub css_context: String,
    /// Resolution metadata and missing candidates that must remain observable.
    pub resolution_files: BTreeSet<String>,
    /// Consumed-module directories whose file membership can change resolution.
    pub resolution_directories: BTreeMap<String, BTreeSet<String>>,
    /// The folders that the template imports read, for each lookup. Empty outside Serve.
    pub template_folders: BTreeMap<String, Vec<TemplateFolder>>,
    /// The physical folder where each template import starts, as it is written, and each link that
    /// one matches, with its real path.
    pub template_ways: BTreeMap<PathBuf, PathBuf>,
    /// The folders of `template_ways` that only a passed package copy gave.
    pub passed_folders: BTreeSet<PathBuf>,
    /// The dependency folder that admits each resolution file or directory of a dependency.
    /// Empty when the fields above keep logical names, outside Serve.
    pub resolution_roots: BTreeMap<String, PathBuf>,
    /// The real path that each resolution file and directory had when Serve mapped it, or none
    /// for an absent one. A path whose projection failed has no entry. Empty outside Serve.
    pub resolution_targets: BTreeMap<String, Option<PathBuf>>,
    /// Exact consumed-byte digests; a missing digest remains explicit for static validation.
    pub module_digests: BTreeMap<String, Option<String>>,
    /// Logical module paths that used the asset-default loader.
    pub imported_assets: BTreeSet<String>,
    /// Logical module paths and ordered imports, including dependencies.
    pub modules: BTreeMap<String, Vec<String>>,
    /// The stylesheets that each module imports for a value, such as with `?raw`. Their
    /// bytes are render inputs, and such an import links no stylesheet. For an installed
    /// module of a base, also the repository files that Node loaded behind it.
    pub value_imports: BTreeMap<String, BTreeSet<String>>,
    /// Each name by which a template import of a module reaches a file through a link, with the
    /// logical path of the file. The names are render inputs, and no other field shows them.
    pub linked_names: BTreeMap<String, Vec<(String, String)>>,
    /// Files that plugins of a Vite setup loaded or reported while Vite transformed a module.
    /// The list can name a module of the graph too.
    pub plugin_sources: Vec<String>,
    /// Per-folder module and stylesheet inputs when Vite compiles several folders.
    pub folder_graphs: Arc<[JavaScriptFolderGraph]>,
    /// Module targets reached by a bundled package-name import.
    pub package_imports: BTreeSet<String>,
    /// Paths by which imports reach their modules through a symbolic link. They are no render
    /// input. The comparison checks whether Git ignores one of the links.
    pub import_links: Vec<String>,
    /// Digest of the bundle settings without the source root, the selected dependency
    /// directories, and the resolved runtime packages, shared by every render input key.
    pub environment: String,
    /// Present resolution files by logical name without the installed-input prefix.
    pub resolution_digests: BTreeMap<String, String>,
    /// Selected previews by folder, with no module name when the graph cannot name it.
    pub storybook_previews: BTreeMap<String, Option<String>>,
    /// The graph name of each entry module, stories file, and renderer, by its
    /// repository-relative path. Folder graphs hold their own names instead. A module
    /// that the graph does not name is absent.
    pub root_modules: BTreeMap<String, String>,
    /// Digests of Vite stylesheet inputs keyed by the preview module that consumes them.
    pub preview_stylesheet_digests: BTreeMap<String, String>,
    /// CSS Modules stylesheet path to the digest of its class map.
    pub class_map_digests: BTreeMap<String, String>,
    /// Names of the packages that the sidecar loads at render time and does not bundle.
    pub runtime_packages: BTreeSet<String>,
    /// Handles of the definitions that the unattributed API made, whose declaring module
    /// the sidecar does not report.
    pub unattributed: BTreeSet<String>,
    /// Story component registration inputs, in handle order.
    pub story_registrations: Arc<[StoryRegistration]>,
}

/// One story component lookup and the module closures that can observe it.
#[derive(Clone, Debug)]
pub struct StoryRegistration {
    /// The stories entry whose binding supplies the resolved path and title.
    pub handle: String,
    /// Component identity, or `opaque` when the core uses the stories closure.
    pub identity: String,
    /// Whether a use receives implicit content slots.
    pub content_slots: bool,
    /// Declaring modules by graph. An empty map addresses the shared render input.
    pub modules: BTreeMap<String, Vec<String>>,
}

/// Private render inputs of the graph of the Vite setup that compiles a set of
/// entries, when the parts of a side have two or more setups.
#[derive(Clone, Debug)]
pub struct JavaScriptFolderGraph {
    /// The setup of the graph, which names the graph: the repository-relative
    /// Storybook folder of a Storybook setup, or `./` and the repository-relative
    /// base folder of an app setup.
    pub folder: String,
    /// Discovered JavaScript entry and stories modules of this graph.
    pub roots: BTreeSet<String>,
    /// Each renderer module that this graph defers, with the outcome of its compile
    /// in this graph.
    pub renderers: BTreeMap<String, FolderRenderer>,
    /// The name in this graph of each root and of each ready renderer, by its
    /// repository-relative path.
    pub root_modules: BTreeMap<String, String>,
    /// Logical modules and their ordered imports in this graph.
    pub modules: BTreeMap<String, Vec<String>>,
    /// The files that each module imports for a value in this graph.
    pub value_imports: BTreeMap<String, BTreeSet<String>>,
    /// Consumed bytes of those modules.
    pub module_digests: BTreeMap<String, Option<String>>,
    /// Logical render inputs of the graph and its imported stylesheets.
    pub resolution_digests: BTreeMap<String, String>,
    /// CSS Module binding digest by stylesheet.
    pub class_map_digests: BTreeMap<String, String>,
    /// Transformed stylesheet input digest by preview module.
    pub preview_stylesheet_digests: BTreeMap<String, String>,
    /// Digest of the Vite setup of this graph.
    pub setup_digest: String,
}

/// The outcome of the compile of one renderer module in a folder graph.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum FolderRenderer {
    /// The graph holds the renderer and its imports.
    Ready,
    /// The renderer did not compile in the graph.
    Failed {
        /// The compile diagnostic.
        message: String,
    },
}

/// A JavaScript definition's rendering operation.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum RenderMethod {
    /// React screen.
    #[default]
    Screen,
    /// Registered React component.
    Component,
    /// Storybook parent or saved story.
    Story,
    /// Complete authored document.
    Page,
}

/// One entry's resolved callback and saved React slots.
#[derive(Clone, Debug, Default)]
pub struct RenderSource {
    /// Exporting module and export, independent of source attribution.
    pub handle: String,
    /// Callback operation.
    pub method: RenderMethod,
    /// Slot name to opaque generation-owned React value.
    pub slots: BTreeMap<String, String>,
    /// Config-relative public component CSS declarations.
    pub stylesheets: Vec<String>,
}

/// JavaScript metadata stays private and never enters the read model.
#[derive(Clone, Debug, Default)]
pub struct JavaScriptCatalogue {
    /// Complete resolved handle table, including non-rendered definitions.
    pub bindings: BTreeMap<String, ResolvedDefinition>,
    /// Loaded generation, absent for an HTML-only catalogue.
    pub generation: Option<JavaScriptGeneration>,
    /// Effective parent and variant paths to their rendering recipes.
    pub entries: BTreeMap<String, RenderSource>,
}

/// Storybook annotations enrich controls and their live bounds without changing the schema.
#[derive(Clone, Debug, Default)]
pub struct StoryControlHint {
    /// Primitive select choices.
    pub options: Option<Vec<Primitive>>,
    /// Optional control bounds.
    pub minimum: Option<Number>,
    /// Optional control bound.
    pub maximum: Option<Number>,
    /// Optional positive step.
    pub step: Option<Number>,
    /// Display label.
    pub label: Option<String>,
    /// Help text.
    pub description: Option<String>,
}

/// Non-data inference diagnostic before its final path exists.
#[derive(Clone, Debug)]
pub struct ExcludedProp {
    /// Saved variant slug, absent for the parent's own props.
    pub variant: Option<String>,
    /// Excluded top-level key.
    pub key: String,
}

/// Ignored Storybook parameter before its final entry path exists.
#[derive(Clone, Debug)]
pub struct IgnoredStoryParameter {
    /// Dotted parameter path.
    pub path: String,
    /// Warning reason text for this value, Mokly's words.
    pub reason: Fixed,
}

/// A path reference or an imported definition handle.
#[derive(Clone, Debug)]
pub enum EntryReference {
    /// Authored complete or relative path.
    Path(String),
    /// Handle resolved after all definitions have their final paths.
    Handle(String),
}

/// Provider-only metadata for one exported definition.
#[derive(Clone, Debug, Default)]
pub struct ProvidedRendering {
    /// Source diagnostics retained with invalid but identifiable definitions.
    pub issues: Vec<DefinitionIssue>,
    /// Rendering recipes keyed by slug; the empty key selects the parent.
    pub entries: BTreeMap<String, RenderSource>,
    /// Per-entry Storybook hints, keyed by slug.
    pub story_hints: BTreeMap<String, BTreeMap<String, StoryControlHint>>,
    /// Excluded data keys awaiting identity resolution.
    pub excluded_props: Vec<ExcludedProp>,
    /// Ignored Storybook parameters keyed by slug, with the empty key for the parent.
    pub ignored_parameters: BTreeMap<String, Vec<IgnoredStoryParameter>>,
    /// Parent and variant flow memberships keyed by slug.
    pub use_cases: BTreeMap<String, Vec<EntryReference>>,
    /// Imported screen references in step order.
    pub steps: Vec<EntryReference>,
}

/// A definition diagnostic whose optional variant path awaits parent derivation.
#[derive(Clone, Debug)]
pub struct DefinitionIssue {
    /// Saved variant slug, when known.
    pub variant: Option<String>,
    /// Original typed authoring issue.
    pub issue: Issue,
}

/// Resolved public identity for a described definition handle.
#[derive(Clone, Debug)]
pub struct ResolvedDefinition {
    /// Complete entry or folder path.
    pub path: String,
    /// Effective title.
    pub title: String,
}
