//! Definition and graph factories capture one immutable view of the source trees.

use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::definition_provider::{DefinitionProvider, Definitions};
use mokly_catalogue::discovery::SourceFile;
use mokly_catalogue::error::{CatalogueError, InternalError};
use mokly_graph::source_snapshot::SourceSnapshot;
use mokly_graph::types::{GraphFactory, RenderGraph};
use mokly_source_interface::tree::SourceTree;

use crate::definitions;
use crate::graph::JavaScriptGraph;
use crate::runtime::Runtime;

impl Runtime {
    fn snapshot(&self, tree: &Arc<dyn SourceTree>) -> Arc<dyn SourceTree> {
        Arc::new(SourceSnapshot::new(tree.clone()).recording(self.read_states.clone()))
    }
}

impl DefinitionProvider for Runtime {
    fn describe(
        &self,
        config: &ResolvedConfig,
        files: &[SourceFile],
    ) -> mokly_catalogue::error::Result<Definitions> {
        let _describing = self
            .describing
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let mut attempt = self.clone();
        attempt.tree = self.snapshot(&self.tree);
        attempt.dependency_tree = self.snapshot(&self.dependency_tree);
        match definitions::describe(&attempt, config, files) {
            Ok(definitions) => Ok(definitions),
            Err(source) => match source.diagnostic() {
                Some(diagnostic) => Err(CatalogueError::Runtime {
                    source: diagnostic,
                    cause: Some(Box::new(source)),
                }),
                None => Err(CatalogueError::Internal(InternalError::Provider {
                    source: Box::new(source),
                })),
            },
        }
    }
}

impl GraphFactory for Runtime {
    fn create(&self, _config: &ResolvedConfig) -> mokly_graph::error::Result<Arc<dyn RenderGraph>> {
        let mut runtime = self.clone();
        runtime.tree = self.snapshot(&self.tree);
        runtime.dependency_tree = self.snapshot(&self.dependency_tree);
        Ok(Arc::new(JavaScriptGraph { runtime }))
    }
}
