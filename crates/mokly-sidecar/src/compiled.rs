//! Immutable compiled recipes restore live generations without reading changed sources.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::methods::{Bundle, BundleCapture};
use crate::results::Module;
use crate::storybook::PreviewSelection;
pub use crate::vite_recipe::{
    StorybookLinks, ViteExternalType, ViteFetchResult, ViteModuleFetch, ViteRecipe,
};

/// One physical filesystem observation used only to validate compilation reuse.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum PhysicalInput {
    /// The candidate does not exist.
    Absent,
    /// No regular file is at the path. It is absent, or it is a directory or a link that reaches
    /// a directory or nothing.
    NoFile,
    /// A canonical regular-file path, without a dependency on its content.
    FilePath,
    /// A regular file's SHA-256 content digest.
    File {
        /// The regular file's SHA-256 content digest.
        digest: String,
    },
    /// The `device:file:length:modified` state of the regular file that the path reaches, without
    /// a read of its content.
    State {
        /// The state of the regular file.
        state: String,
    },
    /// Every entry of a searched directory, including directories and links.
    Directory {
        /// Complete entries ordered by their UTF-8 names.
        entries: Vec<PhysicalEntry>,
    },
    /// The entries of a passed directory that esbuild can take for a part of a used path,
    /// because it compares names without letter case.
    Spellings {
        /// The used entries and each other spelling of them, in filesystem order for each name.
        /// Empty for a directory that cannot be listed.
        entries: Vec<PhysicalEntry>,
    },
    /// The canonical target of a lexical link in a candidate path.
    Link {
        /// The canonical filesystem target of the lexical link.
        target: String,
    },
}

/// The filesystem kind of one directory entry.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(rename_all = "camelCase")]
pub enum PhysicalEntryKind {
    /// A regular file.
    File,
    /// A directory.
    Directory,
    /// A symbolic link that reaches no directory.
    Link,
    /// A symbolic link or junction that reaches a directory.
    DirectoryLink,
    /// An entry which cannot supply a module.
    Other,
}

/// A directory member and the real target of a link, when present.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct PhysicalEntry {
    /// The member's exact filesystem name.
    pub name: String,
    /// Its filesystem kind, which says for a link whether it reaches a directory.
    pub kind: PhysicalEntryKind,
    /// The canonical target for a link, absent for other kinds and for a link without one.
    pub target: Option<String>,
}

/// A deliberate omission of capture, admitted only by the matching live request.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(rename_all = "camelCase")]
pub enum UncapturedEvidence {
    /// Serve edit compilation kept live checks and private package-folder file observations.
    ServeEdit,
}

/// Bounded physical observations kept apart from render-key and watch metadata.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct ReuseEvidence {
    /// False when a limit, failed read, or unsupported resolution leaves a gap.
    pub complete: bool,
    /// Capture witnesses proved a stable view on supported local volumes.
    pub durable: bool,
    /// Explicit live-only capture omission, never a durable recipe.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub uncaptured: Option<UncapturedEvidence>,
    /// Physical paths and the observations that both reuse checks must reread.
    pub inputs: BTreeMap<String, PhysicalInput>,
}

impl ReuseEvidence {
    /// Physical inputs cover the compilation without an explicit capture omission.
    pub fn captured(&self) -> bool {
        self.complete && self.uncaptured.is_none()
    }

    /// A Serve edit omission admits only cache-file observations alongside its live checks.
    pub fn serve_edit(&self) -> bool {
        self.uncaptured == Some(UncapturedEvidence::ServeEdit)
            && !self.complete
            && !self.durable
            && self.inputs.values().all(|input| {
                matches!(
                    input,
                    PhysicalInput::File { .. }
                        | PhysicalInput::FilePath
                        | PhysicalInput::Absent
                        | PhysicalInput::NoFile
                        | PhysicalInput::State { .. }
                        | PhysicalInput::Link { .. }
                )
            })
    }

    /// Full requests require captured inputs; Serve edits also admit their marker.
    pub fn reusable(&self, capture: BundleCapture) -> bool {
        self.captured() || capture == BundleCapture::ServeEdit && self.serve_edit()
    }
}

/// Inputs that the compilation identity hashes together with physical folders.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(rename_all = "camelCase")]
pub struct ContentInputs {
    /// The Mokly, esbuild, Node, and installed program identity without the package root.
    pub toolchain: String,
    /// Digest or absence of each manifest and configuration file that Node or the resolver
    /// looked up, by its physical lookup path. Two paths can reach one file.
    pub manifests: BTreeMap<String, Option<String>>,
}

/// Private compiled code retained for live generations and bounded release reuse.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CompiledGeneration {
    /// Recorded Vite fetches, replayed without a server or source reads.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub vite: Option<ViteRecipe>,
    /// The Mokly, esbuild, Node, package-root, and installed program identity.
    pub toolchain: String,
    /// Identity inputs for a key without physical folders, only with complete evidence.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub content_inputs: Option<ContentInputs>,
    /// Stable compilation metadata absent from per-document render keys.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub metadata_identity: Option<String>,
    /// Cache-only physical inputs, never exported as render or watch inputs.
    pub reuse_evidence: Arc<ReuseEvidence>,
    /// Dependency lookup provenance retained across restored worker generations.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub unmapped_dependency_directories: Option<Vec<String>>,
    /// Compilation identity before evaluation settings.
    pub identity: String,
    /// Compiled CommonJS program.
    pub code: String,
    /// Private authoring import namespace embedded in the program.
    pub runtime_key: String,
    /// Physical selected dependency roots.
    pub dependency_roots: Vec<String>,
    /// Files which require class maps at evaluation.
    pub css_modules: Vec<String>,
    /// Captured entry text used by definition diagnostics.
    pub sources: BTreeMap<String, String>,
    /// Resolved external peers, under the original resolution policy.
    pub peers: BTreeMap<String, Option<String>>,
    /// Physical `@storybook/react` entry selected through each folder's framework.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, String>>")]
    pub storybook_react: BTreeMap<String, String>,
    /// Original preview selection and missing candidates for each compiled folder.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, PreviewSelection>>")]
    pub storybook_previews: BTreeMap<String, PreviewSelection>,
    /// Graph name of each entry module, stories file, and renderer that the virtual entry
    /// imports, by its repository-relative path. With several folder graphs, each graph
    /// holds its own names instead.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, String>>")]
    pub root_modules: BTreeMap<String, String>,
    /// Physical digest-only compilation and peer inputs, including absent preview candidates.
    pub inputs: BTreeMap<String, Option<String>>,
    /// Logical extra inputs for the Rust reuse check.
    pub metadata_inputs: BTreeMap<String, Option<String>>,
    /// Physical consumed-module directories and their file membership.
    pub input_directories: BTreeMap<String, Vec<String>>,
    /// Logical directory membership for the core reuse stamp.
    pub metadata_directories: BTreeMap<String, Vec<String>>,
    /// Each repository-relative path by which an import reaches its module through a symbolic
    /// link. The module graph holds only the target of the link.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub import_links: Vec<String>,
    /// The lookups of the template imports, with the files that they matched.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<TemplateImport>>")]
    pub template_imports: Vec<TemplateImport>,
    /// Physical folder where each template import starts, as the import writes it, with its real
    /// path. A folder outside the source and dependency roots counts too. So does a linked folder of
    /// a package copy that a lookup passed, because another target can give the copy the import.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, String>>")]
    pub template_starts: BTreeMap<String, String>,
    /// The folders of `templateStarts` where no template import starts. A lookup passed the package
    /// copy that holds each of them.
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    #[ts(optional, as = "Option<BTreeSet<String>>")]
    pub passed_folders: BTreeSet<String>,
    /// The source names of the metadata inputs with no file where Serve limits the rebuilds of a new
    /// one: a folder is there, or the package that the import takes is one file.
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    #[ts(optional, as = "Option<BTreeSet<String>>")]
    pub limited_places: BTreeSet<String>,
}

/// One lookup of a template import, such as ``import(`./l/${name}.js`)``. esbuild bundles each
/// file that it matches, so a new match changes the bundle.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct TemplateImport {
    /// Physical folder where the lookup starts.
    pub directory: String,
    /// Logical name of that folder for the core reuse stamp.
    pub name: String,
    /// Regular expression of each matched path below the folder.
    pub expression: String,
    /// Whether the lookup also reads the folders below.
    pub nested: bool,
    /// The matched paths below the folder, without those in a `.git` or `node_modules` folder.
    pub files: Vec<String>,
    /// The physical path of each of these files that is a link, with the real path of the file that
    /// esbuild loaded.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<(String, String)>>")]
    pub links: Vec<(String, String)>,
}

/// Install captured code in a fresh worker without invoking esbuild.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct RestoreGeneration {
    /// Original evaluated-lifetime id.
    pub generation: String,
    /// Original side and resolution settings.
    pub params: Bundle,
    /// Module graph, stored once outside the compiled program.
    pub modules: Arc<Vec<Module>>,
    /// Immutable compilation.
    pub compiled: Arc<CompiledGeneration>,
}

impl CompiledGeneration {
    /// Compare the fields used to share compilation inputs between generations.
    pub(super) fn same_recipe(&self, other: &Self) -> bool {
        self.identity == other.identity
            && self.toolchain == other.toolchain
            && self.metadata_identity == other.metadata_identity
            && self.storybook_previews == other.storybook_previews
            && self.root_modules == other.root_modules
            && self.import_links == other.import_links
            && self.reuse_evidence.complete == other.reuse_evidence.complete
            && self.reuse_evidence.uncaptured == other.reuse_evidence.uncaptured
            && self.reuse_evidence.inputs == other.reuse_evidence.inputs
            && self.inputs == other.inputs
            && self.input_directories == other.input_directories
            && self.template_imports == other.template_imports
            && self.template_starts == other.template_starts
            && self.passed_folders == other.passed_folders
            && self.limited_places == other.limited_places
            && self.unmapped_dependency_directories == other.unmapped_dependency_directories
    }
}

#[cfg(test)]
#[path = "_tests_/vite_compiled_tests.rs"]
mod vite_compiled_tests;

#[cfg(test)]
#[path = "_tests_/compiled_evidence_tests.rs"]
mod compiled_evidence_tests;
