//! Base requests that can read sources before the working generation is ready.

use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_git::identity::ObjectId;
use mokly_git::repository::Repository;
use mokly_graph::types::RenderGeneration;

use crate::base_sources::BaseSourcesRequest;

use super::{BaseRequest, HistoricalSources, Steps};

/// Completed head preparation and the reports of a speculative base.
pub trait LateHead: Send + Sync {
    /// Wait for the head generation. Return None when preparation stops or fails.
    fn wait(&self) -> Option<Arc<dyn RenderGeneration>>;
    /// Hold reports from the speculative part of base preparation.
    fn hold(&self) {}
    /// Release or discard the held reports.
    fn settle(&self, _keep: bool) {}
}

/// Base inputs available as soon as the working configuration is ready.
pub struct LateBaseRequest<'a> {
    /// Supplies the working generation once it is ready.
    pub late: &'a dyn LateHead,
    /// Working configuration that locates the same config file at the base.
    pub working_config: &'a ResolvedConfig,
    /// Validated repository.
    pub repository: Arc<dyn Repository>,
    /// Immutable base object id.
    pub commit: ObjectId,
    /// Shared source tree and batched dependency reader.
    pub sources: HistoricalSources,
    /// Effective lifecycle script policy.
    pub install_scripts: bool,
    /// Ordered comparison progress recorder.
    pub steps: Arc<dyn Steps>,
}

impl LateBaseRequest<'_> {
    /// Borrow the inputs that source preparation needs.
    pub fn source_request(&self) -> BaseSourcesRequest<'_> {
        BaseSourcesRequest {
            working_config: self.working_config,
            repository: self.repository.clone(),
            commit: self.commit.clone(),
            sources: &self.sources,
            install_scripts: self.install_scripts,
            steps: self.steps.clone(),
        }
    }

    /// Make a validation request with the available head evidence.
    pub fn with_head<'a>(&'a self, head: Option<&'a dyn RenderGeneration>) -> BaseRequest<'a> {
        BaseRequest {
            head,
            working_config: self.working_config,
            repository: self.repository.clone(),
            commit: self.commit.clone(),
            sources: self.sources.clone(),
            install_scripts: self.install_scripts,
            steps: self.steps.clone(),
        }
    }
}
