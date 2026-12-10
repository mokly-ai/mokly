//! Start waiting sessions under the same workspace and sandbox locks as a send.

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_sandboxes::BranchSandboxState;
use mkc_store_interface::agent_session_events::{TurnEndEvent, TurnEndState, TurnError};
use mkc_store_interface::agent_session_messages::AgentDispatchCandidate;
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::{ApiError, Result};

use super::lifecycle;
use super::login::TurnPayer;
use super::service::{AgentTurnService, StartTurn};

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/agent_turns/dispatch] session disappeared during dispatch")]
struct MissingSession;

pub(super) fn start_waiting(
    queries: &mut dyn Queries,
    turns: &dyn AgentTurnService,
    candidate: AgentDispatchCandidate,
    at: DateTime<Utc>,
    id: Uuid,
) -> Result<()> {
    if queries
        .lock_agent_session_plan(candidate.workspace)?
        .is_none()
    {
        return Ok(());
    }
    let Some(sandbox) = queries.lock_agent_branch_sandbox(candidate.branch)? else {
        return Ok(());
    };
    if sandbox.id != candidate.sandbox
        || sandbox.state != BranchSandboxState::Running
        || queries.running_agent_turn(candidate.session, at)?.is_some()
        || queries.agent_session_turn_awaits_end(candidate.session)?
    {
        return Ok(());
    }
    let Some(session) = queries.agent_session(candidate.project, candidate.session, at)? else {
        return Ok(());
    };
    let messages = queries.waiting_agent_session_messages(candidate.session)?;
    let Some((first, later)) = messages.split_first() else {
        return Ok(());
    };
    let payer = TurnPayer {
        workspace: candidate.workspace,
        starter: session.start.starter.id,
        agent: session.start.agent,
    };
    let login = turns.select_login(queries, payer)?;
    let event = match login {
        Some(login) => turns.start(
            queries,
            &StartTurn {
                id,
                sandbox: sandbox.id,
                session: &session.start,
                new_session: false,
                at,
                login,
                first,
                later,
            },
        )?,
        None => lifecycle::turn_event(id, first, later),
    };
    if queries
        .lock_agent_session(candidate.project, candidate.session, at)?
        .is_none()
    {
        return Err(ApiError::internal(MissingSession));
    }
    turns.record_start(queries, candidate.session, at, event)?;
    if login.is_none() {
        queries.append_agent_session_event(candidate.session, at, &login_required(id))?;
    }
    Ok(())
}

fn login_required(id: Uuid) -> SessionEventKind {
    SessionEventKind::TurnEnd(TurnEndEvent {
        turn_id: id.to_string(),
        thread: None,
        state: TurnEndState::Failed,
        cause: None,
        duration_ms: 0,
        files: Vec::new(),
        omitted_file_count: 0,
        files_unavailable: true,
        error: Some(TurnError {
            code: "login-required".to_owned(),
            message: "An agent login is required.".to_owned(),
        }),
        end_reason: None,
    })
}
