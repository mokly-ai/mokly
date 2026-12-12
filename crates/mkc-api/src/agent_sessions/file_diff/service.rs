//! Authorize a turn file read, then wait for its runner outside the store transaction.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_domain::ids::UserId;
use mkc_store_interface::store::Store;

use crate::api_transaction;
use crate::connect::link::{LinkListener, RunnerDiffError};
use crate::error::{AgentSessionError, ApiError, Result};

use super::admission::{DiffPlan, admit};
use super::input::DiffTarget;
use super::view::AgentFileDiffView;

/// Read a turn file's diff in blocking and asynchronous phases.
#[cfg_attr(test, unimock::unimock(api = [AdmitAgentFileDiffMock, ReadAgentFileDiffMock]))]
#[async_trait]
pub(crate) trait AgentFileDiffs: Send + Sync {
    /// Check the reader, locate the file, and select its current sandbox link.
    fn admit(&self, reader: UserId, target: &DiffTarget) -> Result<DiffPlan>;
    /// Read the diff from the runner on the selected link.
    async fn read(&self, plan: DiffPlan) -> Result<AgentFileDiffView>;
}

/// File diff service over the platform store and the link listener.
pub(crate) struct AgentFileDiffService {
    /// Storage for sessions, turns, and sandbox state.
    pub(crate) store: Arc<dyn Store>,
    /// The listener that routes to the current runner channel.
    pub(crate) links: Arc<dyn LinkListener>,
}

#[async_trait]
impl AgentFileDiffs for AgentFileDiffService {
    fn admit(&self, reader: UserId, target: &DiffTarget) -> Result<DiffPlan> {
        api_transaction::run(
            self.store.as_ref(),
            true,
            "admit agent file diff",
            |queries| admit(queries, reader, target),
        )
    }

    async fn read(&self, plan: DiffPlan) -> Result<AgentFileDiffView> {
        match self.links.diff(plan.link_id, plan.request).await {
            Ok(outcome) => Ok(outcome.into()),
            Err(
                RunnerDiffError::NotHeld
                | RunnerDiffError::Offline
                | RunnerDiffError::Unreachable
                | RunnerDiffError::Timeout,
            ) => Err(ApiError::AgentSession(AgentSessionError::RunnerUnavailable)),
            Err(error @ RunnerDiffError::Failed) => Err(ApiError::internal(error)),
        }
    }
}
