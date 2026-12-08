//! Sidecar-reported stylesheet metadata and the shared stores of a runtime enter the same
//! HTML graph path.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_css::reference_cache::{MemoryReferenceCache, ReferenceCache};
use mokly_css::types::{OpaqueAsset, StylesheetRoot};

use crate::document_store::Persistence;
use crate::public_inputs::{ClosureInputs, MemoryClosureInputs};
use crate::render_inputs::RenderKeys;
use crate::resource_inputs::{MemoryResourceInputs, ResourceInputs};

/// The charge bound of one style memo. A scan with one short reference costs about 350
/// bytes, so the bound keeps about 12,000 distinct texts.
pub const STYLE_REFERENCE_BYTES: usize = 4 * 1024 * 1024;

/// One asset-default import with its captured source and deterministic importer.
#[derive(Clone, Debug)]
pub struct ImportedAsset {
    /// Confined source identity and digest captured from the consumed bytes.
    pub asset: OpaqueAsset,
    /// Logical importing module used for portability diagnostics.
    pub module: String,
}

/// Folder graph order and the exporting modules that render with each graph's renderer.
#[derive(Clone, Debug)]
pub struct RendererFolders {
    /// Folder paths in configuration order.
    pub order: Vec<String>,
    /// React screen and component modules mapped to their folder paths.
    pub by_module: BTreeMap<String, String>,
}

/// Validated source metadata supplied by a bundle and description adapter, and the stores
/// that related generations share.
#[derive(Clone, Debug)]
pub struct DeliveryInputs {
    /// Serve-only document reuse. Direct and one-shot callers leave it absent.
    pub persistence: Option<Persistence>,
    /// Lazy resource dependencies shared by related graph generations.
    pub resources: Arc<dyn ResourceInputs>,
    /// Authored closure files shared by equal document keys across generations.
    pub closures: Arc<dyn ClosureInputs>,
    /// Inline style reference scans shared by the generations of one runtime.
    pub style_references: Arc<dyn ReferenceCache>,
    /// Authored dependency directories mapped to the bundle's logical root prefixes.
    pub dependency_aliases: BTreeMap<String, String>,
    /// Render input keys of the sidecar bundle's entry modules, when JavaScript renders.
    pub render_keys: Option<Arc<RenderKeys>>,
    /// Renderer, preview, and entry-module CSS roots from the module graph.
    pub stylesheet_roots: Vec<StylesheetRoot>,
    /// Renderer folder information, present when folder graphs are active.
    pub renderer_folders: Option<RendererFolders>,
    /// Stories file to its selected preview module.
    pub story_previews: BTreeMap<String, String>,
    /// Imported assets known before document planning and validation.
    pub imported_assets: Vec<ImportedAsset>,
    /// Component parent path to its declared public CSS, as repository paths
    /// resolved from the base folder of the component's part, in authored order.
    pub component_stylesheets: BTreeMap<String, Vec<String>>,
    /// Parent definition path to its exporting entry module, independent of attribution.
    pub entry_modules: BTreeMap<String, String>,
}

impl Default for DeliveryInputs {
    fn default() -> Self {
        Self {
            persistence: None,
            resources: Arc::new(MemoryResourceInputs::default()),
            closures: Arc::new(MemoryClosureInputs::default()),
            style_references: Arc::new(MemoryReferenceCache::new(STYLE_REFERENCE_BYTES)),
            dependency_aliases: BTreeMap::new(),
            render_keys: None,
            stylesheet_roots: Vec::new(),
            renderer_folders: None,
            story_previews: BTreeMap::new(),
            imported_assets: Vec::new(),
            component_stylesheets: BTreeMap::new(),
            entry_modules: BTreeMap::new(),
        }
    }
}
