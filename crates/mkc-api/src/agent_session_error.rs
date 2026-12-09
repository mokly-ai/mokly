//! Public refusals shared by agent session starts and messages, and the
//! refusals of Open pull request.

use thiserror::Error;

use crate::error_data::{AgentLoginRequired, AgentMinutesSpent, AgentSandboxLimit};

/// Agent session reasons delegated by the API error contract.
#[derive(Debug, Error, rpc_error::RpcError)]
pub enum AgentSessionError {
    /// The workspace has used its available session minutes.
    #[error("[mkc-api/agent_session_error] agent-minutes-spent")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "agent-minutes-spent",
        message = "This workspace is out of session minutes."
    )]
    MinutesSpent(AgentMinutesSpent),
    /// No available Claude login can run the message.
    #[error("[mkc-api/agent_session_error] agent-login-required")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "agent-login-required",
        message = "Connect a Claude login to continue."
    )]
    LoginRequired(AgentLoginRequired),
    /// Two other branches of the workspace hold the two places of unpaused
    /// sandboxes, and each runs a turn or starts its sandbox.
    #[error("[mkc-api/agent_session_error] agent-sandbox-limit")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "agent-sandbox-limit",
        message = "Two branches are running turns in this workspace."
    )]
    SandboxLimit(AgentSandboxLimit),
    /// Mokly holds no GitHub token of the reader that it can use, or GitHub
    /// refused that token. Only a new GitHub sign-in helps.
    #[error("[mkc-api/agent_session_error] github-sign-in-required")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "github-sign-in-required",
        message = "Sign in with GitHub again."
    )]
    GitHubSignInRequired,
    /// GitHub does not have the agent branch, or the branch has no commit
    /// that the base of its pull request lacks.
    #[error("[mkc-api/agent_session_error] pull-request-no-commits")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "pull-request-no-commits",
        message = "Push a commit to the branch first."
    )]
    PullRequestNoCommits,
    /// GitHub no longer has the start branch, and no merged pull request of
    /// the start branch gives another base.
    #[error("[mkc-api/agent_session_error] start-branch-missing")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "start-branch-missing",
        message = "The start branch is no longer on GitHub."
    )]
    StartBranchMissing,
}
