//! Async persistence sink for already-redacted chunks and lease-fenced progress.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use mkc_auth::runtime::Runtime;
use mkc_build_interface::error;
use mkc_build_interface::log::{BuildLogChunk, BuildLogSink, BuildStream};
use mkc_build_interface::outcome::BuildStep;
use mkc_domain::ids::{BuildId, ProjectId};
use mkc_store_interface::build::Build;
use mkc_store_interface::build_log::{BuildLogAppend, NewBuildLogChunk};
use mkc_store_interface::build_state;
use tokio::sync::watch;
use uuid::Uuid;

use crate::error::{Error, ErrorResultExt, Result};
use crate::transaction::Transactions;

use super::service::BuildShutdown;

#[derive(Debug, thiserror::Error)]
pub(super) enum AttemptFailure {
    #[error("[mkc-publications/build_worker] attempt lost its progress fence")]
    Lost,
}

pub(super) fn lost() -> Error {
    Error::internal(AttemptFailure::Lost)
}

pub(super) struct AttemptSink {
    pub(super) transactions: Arc<dyn Transactions>,
    pub(super) runtime: Arc<dyn Runtime>,
    pub(super) build: BuildId,
    pub(super) project: ProjectId,
    pub(super) operation: Uuid,
    pub(super) lease: Uuid,
    pub(super) expiry: watch::Sender<DateTime<Utc>>,
    pub(super) detach: BuildShutdown,
    pub(super) stopped: AtomicBool,
    pub(super) sandbox: Arc<OnceLock<String>>,
    pub(super) retaining_sandbox: AtomicBool,
    pub(super) launch_intent: AtomicBool,
    pub(super) publishing: Arc<AtomicBool>,
}

impl AttemptSink {
    pub(super) fn new(
        transactions: Arc<dyn Transactions>,
        runtime: Arc<dyn Runtime>,
        build: &Build,
        resuming: bool,
    ) -> Result<Self> {
        Ok(Self {
            transactions,
            runtime,
            build: build.id,
            project: build.project_id,
            operation: build.attempt_operation_id.ok_or_else(lost)?,
            lease: build.lease_token.ok_or_else(lost)?,
            expiry: watch::Sender::new(build.lease_expires_at.ok_or_else(lost)?),
            detach: BuildShutdown::default(),
            stopped: AtomicBool::new(false),
            sandbox: Arc::new(
                build
                    .sandbox_provider_ref
                    .clone()
                    .map_or_else(OnceLock::new, OnceLock::from),
            ),
            retaining_sandbox: AtomicBool::new(resuming),
            launch_intent: AtomicBool::new(resuming),
            publishing: Arc::new(AtomicBool::new(
                build.step == Some(build_state::BuildStep::Publish),
            )),
        })
    }
}

pub(super) fn store_step(step: BuildStep) -> build_state::BuildStep {
    match step {
        BuildStep::Checkout => build_state::BuildStep::Checkout,
        BuildStep::Install => build_state::BuildStep::Install,
        BuildStep::Publish => build_state::BuildStep::Publish,
    }
}

#[async_trait]
impl BuildLogSink for AttemptSink {
    async fn sandbox_acquired(&self, operation: Uuid, provider_ref: &str) -> error::Result<()> {
        if operation != self.operation {
            return Err(error::Error::internal(AttemptFailure::Lost));
        }
        let transactions = self.transactions.clone();
        let runtime = self.runtime.clone();
        let id = self.build;
        let lease = self.lease;
        let provider_ref = provider_ref.to_owned();
        let sandbox = self.sandbox.clone();
        let result = error::ErrorResultExt::context(
            tokio::task::spawn_blocking(move || {
                transactions.run(false, &mut |queries| {
                    if !queries
                        .record_build_sandbox(id, lease, &provider_ref, &|| runtime.now())
                        .context("record owned build sandbox")?
                    {
                        return Err(lost());
                    }
                    Ok(())
                })?;
                let _ = sandbox.set(provider_ref);
                Ok::<_, Error>(())
            })
            .await,
            "join build sandbox record",
        )?;
        error::ErrorResultExt::context(result, "persist build sandbox")
    }

    async fn step_started(&self, operation: Uuid, step: BuildStep) -> error::Result<()> {
        if operation != self.operation {
            return Err(error::Error::internal(AttemptFailure::Lost));
        }
        let transactions = self.transactions.clone();
        let id = self.build;
        let lease = self.lease;
        let at = self.runtime.now();
        let publishing = self.publishing.clone();
        let result = error::ErrorResultExt::context(
            tokio::task::spawn_blocking(move || {
                transactions.run(false, &mut |queries| {
                    if !queries
                        .set_build_step(id, lease, store_step(step), at)
                        .context("record owned build progress")?
                    {
                        return Err(lost());
                    }
                    Ok(())
                })?;
                publishing.store(step == BuildStep::Publish, Ordering::Release);
                Ok::<_, Error>(())
            })
            .await,
            "join build progress",
        )?;
        error::ErrorResultExt::context(result, "persist build progress")
    }

    async fn write(&self, chunk: BuildLogChunk) -> error::Result<()> {
        if chunk.attempt_operation_id != self.operation || self.stopped.load(Ordering::Acquire) {
            return Ok(());
        }
        let transactions = self.transactions.clone();
        let id = self.build;
        let file_offsets = chunk.file_offsets;
        let chunk = NewBuildLogChunk {
            attempt_operation_id: chunk.attempt_operation_id,
            step: Some(store_step(chunk.step)),
            stream: match chunk.stream {
                BuildStream::Stdout => build_state::BuildStream::Stdout,
                BuildStream::Stderr => build_state::BuildStream::Stderr,
                BuildStream::System => build_state::BuildStream::System,
            },
            bytes: chunk.bytes,
            created_at: self.runtime.now(),
        };
        let result = error::ErrorResultExt::context(
            tokio::task::spawn_blocking(move || {
                let mut publish = None;
                transactions.run(false, &mut |queries| {
                    if let Some(offsets) = &file_offsets {
                        publish = Some(
                            queries
                                .append_publish_log(id, &chunk, offsets.clone())
                                .context("append redacted publish output")?,
                        );
                    } else {
                        queries
                            .append_build_log(id, &chunk)
                            .context("append redacted build log")?;
                    }
                    Ok(())
                })?;
                Ok::<_, Error>(publish)
            })
            .await,
            "join build log append",
        )?;
        if let Some(BuildLogAppend::OffsetMismatch { current_offset }) =
            error::ErrorResultExt::context(result, "persist build log")?
        {
            return Err(error::Error::PublishOffsetMismatch { current_offset });
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "_tests_/sink_persistence_tests.rs"]
mod persistence_tests;
