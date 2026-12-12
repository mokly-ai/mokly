//! Route file diff requests to the replica that holds a link.

use runner_protocol::files::reads::FileDiffOutcome;
use runner_protocol::ids::RootId;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use uuid::Uuid;

use super::State;

/// The real file identity from a runner's turn receipt.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RunnerDiffRequest {
    /// The runner's file root.
    pub root_id: RootId,
    /// The path relative to that root.
    pub path: String,
}

/// A diff request could not reach the runner or get a reply.
#[derive(Clone, Copy, Debug, Error, PartialEq, Eq)]
pub enum RunnerDiffError {
    /// The replica does not hold the socket for this link.
    #[error("[mkc-api/connect/link] diff link is not held by this replica")]
    NotHeld,
    /// The link or its runner channel is offline.
    #[error("[mkc-api/connect/link] diff runner is offline")]
    Offline,
    /// The owning replica has no address or cannot be reached.
    #[error("[mkc-api/connect/link] diff replica is unreachable")]
    Unreachable,
    /// The runner or its replica did not answer within the deadline.
    #[error("[mkc-api/connect/link] diff request timed out")]
    Timeout,
    /// An unexpected failure prevented the diff read.
    #[error("[mkc-api/connect/link] diff request failed")]
    Failed,
}

/// Answer to a diff request on the internal port.
#[derive(Serialize, Deserialize)]
#[serde(tag = "answer", rename_all = "kebab-case")]
pub(super) enum DiffAnswer {
    /// The runner answered the command.
    Runner {
        /// The runner outcome with file versions cleared.
        result: FileDiffOutcome,
    },
    /// This link has no open runner channel here.
    Offline,
    /// This replica does not hold the link.
    NotHeld,
    /// The runner did not answer within its deadline.
    Timeout,
}

impl State {
    /// Use a local socket when present. Otherwise look up the owning replica.
    pub(super) async fn diff(
        &self,
        link_id: Uuid,
        request: RunnerDiffRequest,
    ) -> Result<FileDiffOutcome, RunnerDiffError> {
        if self.registry.get(link_id).is_some() {
            return self.send_diff(link_id, request).await;
        }
        let route = match self
            .query("find connect diff route", move |records| {
                records.route(link_id)
            })
            .await
        {
            Ok(route) => route.ok_or(RunnerDiffError::Offline)?,
            Err(error) => {
                tracing::warn!(%link_id, ?error, "read connect diff route failed");
                return Err(RunnerDiffError::Failed);
            }
        };
        if route.replica_id == self.replica_id {
            return Err(RunnerDiffError::NotHeld);
        }
        let address = route.address.ok_or(RunnerDiffError::Unreachable)?;
        self.replica_diff_client
            .send(address, link_id, request)
            .await
    }

    /// Only a locally held link can answer a request from the internal port.
    pub(super) async fn diff_local(
        &self,
        link_id: Uuid,
        request: RunnerDiffRequest,
    ) -> Result<FileDiffOutcome, RunnerDiffError> {
        self.registry.get(link_id).ok_or(RunnerDiffError::NotHeld)?;
        self.send_diff(link_id, request).await
    }

    async fn send_diff(
        &self,
        link_id: Uuid,
        request: RunnerDiffRequest,
    ) -> Result<FileDiffOutcome, RunnerDiffError> {
        let runner = self.runner.as_ref().ok_or(RunnerDiffError::Offline)?;
        runner.diff(link_id, request).await
    }
}
