//! Validated fixed Serve generation preparation over injected catalogue services.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config::ConfigLoader;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::preparation::CatalogueBuilder;
use mokly_css::compile_lookups::CompileLookups;
use mokly_graph::types::{GraphFactory, RenderGeneration};
use mokly_source_interface::read_states::ReadStates;

use crate::build::{BuildChanges, BuildError, BuildSummary};
use crate::grammar::Common;

/// Catalogue state before the listener is reserved; no document has rendered.
pub struct PreparedServe {
    /// Resolved configuration and repository paths.
    pub config: ResolvedConfig,
    /// Document keys and lazy render recipes.
    pub generation: Arc<dyn RenderGeneration>,
    /// Validated counts and startup warnings.
    pub summary: BuildSummary,
    /// A formerly owned watch rule match must enter the Vite setup before publication.
    pub recheck_vite_setup: bool,
    /// The file states that the preparation read, for the comparison before publication.
    pub read_states: Option<Arc<ReadStates>>,
}

/// Preparation boundary shared with later watch candidates.
#[cfg_attr(test, unimock::unimock(api = ServePreparationMock))]
pub trait ServePreparation: Send + Sync {
    /// Validate all source and route identities before binding a port.
    fn prepare(&self, cwd: &Path, options: &Common) -> Result<PreparedServe, BuildError>;
    /// Take the files of the good bundle of the last preparation. A step after the bundle can
    /// fail because of one of them, and its error names none.
    fn bundle_repairs(&self) -> Option<CompileLookups> {
        None
    }
    /// Supply only the final preparation after its watcher inputs are adopted.
    fn adopted(&self, _prepared: &PreparedServe) {}
    /// Cancel and join a failed or abandoned preparation attempt.
    fn discard(&self) {}
}

/// Catalogue preparation through the shared definition and render factories.
pub struct CatalogueServe {
    /// Configuration loading boundary.
    pub config: Arc<dyn ConfigLoader>,
    /// Source preparation and definition provider.
    pub catalogue: Arc<dyn CatalogueBuilder>,
    /// Resolved-config render graph factory.
    pub graphs: Arc<dyn GraphFactory>,
}

impl ServePreparation for CatalogueServe {
    fn prepare(&self, cwd: &Path, options: &Common) -> Result<PreparedServe, BuildError> {
        let config = match self.config.load(cwd, options.config.as_deref()) {
            Ok(config) => config,
            Err(source) => return Err(BuildError::Catalogue { source }),
        };
        let output = config.repo_root.join("mokly-static");
        let prepared = match self.catalogue.prepare(&config, Some(&output)) {
            Ok(prepared) => prepared,
            Err(source) => return Err(BuildError::Catalogue { source }),
        };
        let graph = match self.graphs.create(&config) {
            Ok(graph) => graph,
            Err(source) => {
                return Err(BuildError::Rendering {
                    source: Box::new(source),
                    warnings: prepared.warnings,
                });
            }
        };
        let generation = match graph.prepare(config.clone(), prepared.clone(), Some(&output)) {
            Ok(generation) => generation,
            Err(source) => {
                return Err(BuildError::Rendering {
                    source: Box::new(source),
                    warnings: prepared.warnings,
                });
            }
        };
        let mut counts = BTreeMap::new();
        for entry in &prepared.model.entries {
            *counts.entry(entry.content.kind()).or_default() += 1;
        }
        Ok(PreparedServe {
            recheck_vite_setup: false,
            read_states: None,
            config,
            generation,
            summary: BuildSummary {
                changes: BuildChanges::Disabled,
                documents: 0,
                counts,
                warnings: prepared.warnings,
            },
        })
    }
}
