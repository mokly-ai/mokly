//! Public refusals shared by agent session starts and messages.

use thiserror::Error;

use crate::error_data::AgentMinutesSpent;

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
}
