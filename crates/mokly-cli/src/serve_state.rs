//! Publication construction keeps the render backend and public JSON together.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_catalogue::config::relative;
use mokly_cli::serve::PreparedServe;
use mokly_graph::policy::FilePolicy;
use mokly_server::asset_streams::TemporaryAssets;
use mokly_server::assets::File;
use mokly_server::backend::GraphDocuments;
use mokly_server::diagnostics::FailureText;
use mokly_server::error::{Result, ServerError};
use mokly_server::host_origin::HostHeaders;
use mokly_server::public_read::ConfinedReader;
use mokly_server::snapshot::{Snapshot, SnapshotFactory, SnapshotInput};
use mokly_source_interface::tree::SourceTree;

use crate::serve_changes::ChangeSources;
use crate::serve_live::ServeLive;
use crate::serve_warnings::AttemptWarnings;

#[cfg_attr(test, unimock::unimock(api = ServeStateFactoryMock))]
pub(super) trait ServeStateFactory: Send + Sync {
    fn create(
        &self,
        prepared: &PreparedServe,
        revision: u64,
        warnings: Arc<dyn AttemptWarnings>,
    ) -> Result<Arc<Snapshot>>;
    fn replace(
        &self,
        prepared: &PreparedServe,
        revision: u64,
        _previous: &Snapshot,
        warnings: Arc<dyn AttemptWarnings>,
    ) -> Result<Arc<Snapshot>> {
        self.create(prepared, revision, warnings)
    }
}

pub(super) struct NativeServeState {
    pub(super) changes: Arc<dyn ChangeSources>,
    pub(super) tree: Arc<dyn SourceTree>,
    pub(super) projector: Arc<dyn SnapshotFactory>,
    pub(super) assets: BTreeMap<String, File>,
    pub(super) base: Option<String>,
    /// Reused by each replacement document backend.
    pub(super) host_origin: Option<HostHeaders>,
    /// The generator and isolated listener for the process.
    pub(super) live: Option<Arc<ServeLive>>,
    /// The text of each failed render, which every document backend keeps.
    pub(super) failures: Arc<dyn FailureText>,
}

impl ServeStateFactory for NativeServeState {
    fn create(
        &self,
        prepared: &PreparedServe,
        revision: u64,
        warnings: Arc<dyn AttemptWarnings>,
    ) -> Result<Arc<Snapshot>> {
        self.project(prepared, revision, None, warnings)
    }
    fn replace(
        &self,
        prepared: &PreparedServe,
        revision: u64,
        previous: &Snapshot,
        warnings: Arc<dyn AttemptWarnings>,
    ) -> Result<Arc<Snapshot>> {
        self.project(prepared, revision, Some(previous), warnings)
    }
}
impl NativeServeState {
    fn project(
        &self,
        prepared: &PreparedServe,
        revision: u64,
        previous: Option<&Snapshot>,
        warnings: Arc<dyn AttemptWarnings>,
    ) -> Result<Arc<Snapshot>> {
        let config = &prepared.config;
        let model = &prepared.generation.catalogue().model;
        let policy = match FilePolicy::new(
            self.tree.clone(),
            config,
            &model.sources,
            Default::default(),
            Some(&config.repo_root.join("mokly-static")),
        ) {
            Ok(policy) => policy.with_document_resources(&model.entries),
            Err(source) => return Err(ServerError::Render { source }),
        };
        let mut documents = GraphDocuments::new(
            prepared.generation.clone(),
            Arc::new(ConfinedReader {
                repo_root: config.repo_root.clone(),
                policy: Arc::new(policy),
            }),
            warnings.clone(),
            Arc::new(TemporaryAssets),
        )
        .with_host_origin(self.host_origin.clone())
        .with_failure_text(self.failures.clone());
        if let Some(live) = &self.live {
            let delivery = live.prepare(
                prepared,
                previous,
                self.host_origin.is_some(),
                warnings.clone(),
            )?;
            documents = documents.with_live(delivery.port, delivery.views);
        }
        let documents = Arc::new(match previous {
            Some(previous) => documents.with_replaced(previous),
            None => documents,
        });
        let base = self
            .base
            .clone()
            .or_else(|| {
                config
                    .input
                    .review
                    .as_ref()
                    .and_then(|review| review.base.clone())
            })
            .unwrap_or_else(|| "origin/main".into());
        let input = SnapshotInput {
            documents,
            revision,
            config_path: relative(&config.file, &config.repo_root),
            base: Some(base),
            assets: self.assets.clone(),
        };
        let snapshot = match previous {
            Some(previous) => self
                .projector
                .replace(prepared.generation.clone(), input, previous),
            None => self.projector.create(prepared.generation.clone(), input),
        }?;
        let mut snapshot = (*snapshot).clone();
        let mut generation = (*snapshot.generation).clone();
        generation.changes = Some(self.changes.create(prepared, warnings));
        snapshot.generation = Arc::new(generation);
        Ok(Arc::new(snapshot))
    }
}

#[cfg(test)]
#[path = "_tests_/serve_state_tests.rs"]
mod serve_state_tests;
