//! A place for one more unpaused branch sandbox under a workspace's limit of two, and the
//! `agent-sandbox-limit` refusal when no sandbox can pause.
//!
//! A sandbox is busy while it starts or while a turn of its branch runs. Only a sandbox that
//! is not busy pauses: the one idle longest, then the oldest record.

use mkc_auth::identity::Actor;
use mkc_domain::ids::{ProjectId, UserId};
use mkc_store_interface::agent_sandboxes::UnpausedSandbox;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::{AgentSessionError, ApiError, ApiErrorResultExt, Result};
use crate::error_data::{AgentSandboxLimit, BusyAgentBranch};
use crate::platform::error::Error;
use crate::platform::project_access::{ProjectAccess, ProjectReader};

use super::busy_session::BusyAgentSession;
use super::reads::{branch_read, session};
use super::sandboxes::{LockedRecord, SandboxTrigger};
use super::service::ProjectMember;

/// The most unpaused branch sandboxes of one workspace.
const LIMIT: usize = 2;

impl ProjectMember<'_> {
    /// Lock the workspace's unpaused sandboxes other than those of `branch`, and pause the
    /// idlest of those that are not busy until a place is free. Refuse with
    /// `agent-sandbox-limit` when too few of them can pause.
    pub(super) fn make_place(
        &self,
        queries: &mut dyn Queries,
        trigger: &SandboxTrigger<'_>,
        branch: Option<Uuid>,
    ) -> Result<()> {
        let others: Vec<UnpausedSandbox> = queries
            .lock_unpaused_agent_sandboxes(self.project().organization_id, trigger.at)
            .context("lock the workspace's unpaused branch sandboxes")?
            .into_iter()
            .filter(|sandbox| Some(sandbox.agent_branch_id) != branch)
            .collect();
        let excess = (others.len() + 1).saturating_sub(LIMIT);
        let mut idle: Vec<&UnpausedSandbox> =
            others.iter().filter(|sandbox| !sandbox.busy).collect();
        if idle.len() < excess {
            return Err(limit_refusal(queries, trigger, &others)?);
        }
        idle.sort_by_key(|sandbox| (sandbox.idle_since, sandbox.id));
        for sandbox in idle.into_iter().take(excess) {
            let paused = queries
                .pause_agent_branch_sandbox(sandbox.id, trigger.at, trigger.runtime.id())
                .context("pause the idlest branch sandbox")?;
            if !paused {
                return Err(ApiError::internal(LockedRecord::NotPaused));
            }
        }
        Ok(())
    }
}

/// The refusal at the limit, with one row for each busy sandbox whose project the reader can
/// read with member access, by the creation of its branch, then the branch ID.
fn limit_refusal(
    queries: &mut dyn Queries,
    trigger: &SandboxTrigger<'_>,
    others: &[UnpausedSandbox],
) -> Result<ApiError> {
    let reader = trigger.reader;
    let mut rows = Vec::new();
    for sandbox in others.iter().filter(|sandbox| sandbox.busy) {
        if !member_reads(queries, reader, sandbox.project_id)? {
            continue;
        }
        let branch = branch_read(queries, sandbox.project_id, sandbox.agent_branch_id)?;
        let running = session(queries, sandbox.project_id, sandbox.session_id)?;
        let hidden = queries
            .hidden_agent_session_tabs(reader, &[sandbox.session_id])
            .context("read the reader's hidden session tab")?
            .contains(&sandbox.session_id);
        rows.push((branch, BusyAgentSession::new(running, hidden)));
    }
    rows.sort_by_key(|(branch, _)| (branch.branch.created_at, branch.branch.id));
    let branches = rows
        .into_iter()
        .map(|(branch, session)| BusyAgentBranch {
            branch: branch.into(),
            session,
        })
        .collect();
    Ok(ApiError::AgentSession(AgentSessionError::SandboxLimit(
        AgentSandboxLimit { branches },
    )))
}

/// Whether the reader has member access to the project, through the workspace or a grant.
fn member_reads(queries: &mut dyn Queries, reader: UserId, project: ProjectId) -> Result<bool> {
    let access: &dyn ProjectAccess = &ProjectReader {
        actor: &Actor::User(reader),
    };
    match access.read(queries, project) {
        Ok((_, role)) => Ok(role.is_some()),
        Err(Error::NotFound) => Ok(false),
        Err(error) => Err(error.into()),
    }
}
