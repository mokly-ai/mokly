//! Admit a reader and resolve the real file identity and current runner link.

use mkc_domain::ids::UserId;
use mkc_store_interface::agent_sandboxes::BranchSandboxFact;
use mkc_store_interface::store::Queries;
use runner_protocol::events::BuiltinEvent;
use runner_protocol::files::reports::TurnChangedFile;
use runner_receiver::{StoredEvent, StoredReceipt};
use uuid::Uuid;

use crate::connect::link::RunnerDiffRequest;
use crate::error::{AgentSessionError, ApiError, ApiErrorResultExt, Result};

use super::super::reads::{branch_read, project_member, session};
use super::input::DiffTarget;

#[cfg(test)]
#[path = "_tests_/admission_tests.rs"]
mod admission_tests;

/// The current link and file identity needed by the asynchronous read.
pub(crate) struct DiffPlan {
    /// The current sandbox's online link.
    pub(super) link_id: Uuid,
    /// The real root and path from the stored receipt.
    pub(super) request: RunnerDiffRequest,
}

/// Authorize the file read in the caller's read-only transaction.
///
/// The branch read can see a sandbox replacement committed after the receipt read.
pub(super) fn admit(
    queries: &mut dyn Queries,
    reader: UserId,
    target: &DiffTarget,
) -> Result<DiffPlan> {
    let (project, _) = project_member(queries, target.project, reader)?;
    let session = session(queries, project.id, target.session)?;
    let end = queries
        .agent_turn_end_receipt(target.session, target.turn)
        .context("read diff turn end receipt")?
        .ok_or(ApiError::NotFound)?;
    let receipt = serde_json::from_str(&end.receipt.0).context("decode diff turn end receipt")?;
    let file = changed_file(receipt, target).ok_or(ApiError::NotFound)?;
    if end.sandbox_ended {
        return Err(ApiError::AgentSession(AgentSessionError::SandboxLost));
    }
    let branch = branch_read(queries, project.id, session.start.agent_branch_id)?;
    match (branch.sandbox, branch.sandbox_id == Some(end.sandbox_id)) {
        (BranchSandboxFact::Lost, _) | (_, false) => {
            return Err(ApiError::AgentSession(AgentSessionError::SandboxLost));
        }
        (BranchSandboxFact::Paused, true) => {
            return Err(ApiError::AgentSession(AgentSessionError::SandboxPaused));
        }
        (BranchSandboxFact::Starting(_) | BranchSandboxFact::Running, true) => {}
    }
    let link = branch
        .sandbox_link
        .filter(|link| link.online)
        .ok_or(ApiError::AgentSession(AgentSessionError::RunnerUnavailable))?;
    Ok(DiffPlan {
        link_id: link.id,
        request: RunnerDiffRequest {
            root_id: file.root_id,
            path: file.file.path,
        },
    })
}

fn changed_file(receipt: StoredReceipt, target: &DiffTarget) -> Option<TurnChangedFile> {
    let delivery = receipt.delivery?;
    let ended = delivery.ended_turn?;
    if ended.thread_id.as_str() != target.session.to_string() {
        return None;
    }
    let StoredEvent::Builtin(event) = delivery.event else {
        return None;
    };
    let BuiltinEvent::TurnCompleted(end) = event.event else {
        return None;
    };
    end.files
        .into_iter()
        .nth(usize::try_from(target.index).ok()?)
}
