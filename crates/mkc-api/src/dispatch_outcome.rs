//! The result of the blocking phase of API dispatch, and its async finish.

use crate::agent_sessions_dispatch::{AdmittedFileDiff, AdmittedPullRequest};
use crate::error::Result;
use crate::payload::Reply;
use crate::preview_dispatch::AdmittedPreview;

/// The result of the first blocking phase of API dispatch.
#[expect(
    clippy::large_enum_variant,
    reason = "Ordinary requests usually return a reply, which fits inline without a new allocation."
)]
pub(crate) enum DispatchOutcome {
    /// A response ready to send.
    Reply(Reply),
    /// An admitted password exchange that needs a hash permit.
    Preview(AdmittedPreview),
    /// An admitted press of Open pull request that needs a fresh GitHub token.
    PullRequest(AdmittedPullRequest),
    /// An admitted file diff read that needs a runner reply.
    FileDiff(AdmittedFileDiff),
}

impl DispatchOutcome {
    /// Run the async part of an admitted request, outside the blocking pool.
    pub(crate) async fn finish(self) -> Result<Reply> {
        match self {
            Self::Reply(reply) => Ok(reply),
            Self::Preview(preview) => preview.finish().await,
            Self::PullRequest(pull_request) => pull_request.finish().await,
            Self::FileDiff(diff) => diff.finish().await,
        }
    }
}
