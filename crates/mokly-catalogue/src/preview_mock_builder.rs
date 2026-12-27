//! Catalogue preparation with a JavaScript syntax check for preview warnings.

use std::path::Path;
use std::sync::Arc;

use crate::config_types::ResolvedConfig;
use crate::diagnostic::Warning;
use crate::error::Result;
use crate::preparation::{Builder, CatalogueBuilder, PreparedCatalogue};

struct PreviewMockBuilder {
    builder: Builder,
    scan: fn(&str) -> bool,
}

impl CatalogueBuilder for PreviewMockBuilder {
    fn prepare(&self, config: &ResolvedConfig, output: Option<&Path>) -> Result<PreparedCatalogue> {
        self.prepare_with_warnings(config, output, &mut Vec::new())
    }

    fn prepare_with_warnings(
        &self,
        config: &ResolvedConfig,
        output: Option<&Path>,
        warnings: &mut Vec<Warning>,
    ) -> Result<PreparedCatalogue> {
        self.builder
            .prepare_with_scan(config, output, Some(self.scan), warnings)
    }
}

impl Builder {
    /// Use a JavaScript syntax check for preview warnings during preparation.
    pub fn with_preview_mock_scan(self, scan: fn(&str) -> bool) -> Arc<dyn CatalogueBuilder> {
        Arc::new(PreviewMockBuilder {
            builder: self,
            scan,
        })
    }
}
