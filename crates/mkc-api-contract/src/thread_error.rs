//! Public refusals of the thread operations.

use thiserror::Error;

use crate::error_data::ThreadBranchTaken;

/// Thread reasons delegated by the API error contract.
#[derive(Debug, Error, rpc_error::RpcError)]
pub enum ThreadError {
    /// GitHub refused to make the thread's branch, such as by a rule of the repository.
    #[error("[mkc-api-contract/thread_error] branch-refused")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "branch-refused",
        message = "GitHub refused the new branch."
    )]
    BranchRefused,
    /// Another thread of the project has the branch, archived threads included.
    #[error("[mkc-api-contract/thread_error] thread-branch-taken")]
    #[rpc_error(
        code = "already-exists",
        severity = "warn",
        reason = "thread-branch-taken",
        message = "Another thread already has this branch."
    )]
    BranchTaken(ThreadBranchTaken),
}
