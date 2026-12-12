//! Start waiting sessions under the same workspace and sandbox locks as a send.

use chrono::{DateTime, Utc};
use mkc_auth::identity::Actor;
use mkc_store_interface::agent_sandboxes::BranchSandboxState;
use mkc_store_interface::agent_session_events::{TurnEndEvent, TurnEndState, TurnError};
use mkc_store_interface::agent_session_messages::AgentDispatchCandidate;
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::store::{Queries, Store};
use uuid::Uuid;

use crate::agent_sessions::admission::{TurnAdmission, TurnAdmissionRefusal};
use crate::api_transaction;
use crate::error::{ApiError, Result};
use crate::platform::error::Error;
use crate::platform::project_access::{ProjectAccess, ProjectReader};

use super::lifecycle;
use super::login::TurnPayer;
use super::service::{AgentTurnService, StartTurn};

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/agent_turns/dispatch] session disappeared during dispatch")]
struct MissingSession;

/// Process one dispatch candidate and commit its turn or failed events atomically.
pub(crate) fn run(
    store: &dyn Store,
    turns: &dyn AgentTurnService,
    candidate: AgentDispatchCandidate,
    at: DateTime<Utc>,
    id: Uuid,
) -> Result<()> {
    api_transaction::run(
        store,
        false,
        "dispatch the session's waiting messages",
        |queries| start_waiting(queries, turns, candidate, at, id),
    )
}

fn start_waiting(
    queries: &mut dyn Queries,
    turns: &dyn AgentTurnService,
    candidate: AgentDispatchCandidate,
    at: DateTime<Utc>,
    id: Uuid,
) -> Result<()> {
    let Some(plan) = queries.lock_agent_session_plan(candidate.workspace)? else {
        return Ok(());
    };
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
    let Some(session) = queries.agent_session(candidate.project, candidate.session)? else {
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
    let access: &dyn ProjectAccess = &ProjectReader {
        actor: &Actor::User(payer.starter),
    };
    let admission = match access.read(queries, candidate.project) {
        Ok((project, role)) => TurnAdmission::check(role, plan, project.visibility),
        Err(Error::NotFound) => Err(TurnAdmissionRefusal::PermissionDenied),
        Err(error) => return Err(error.into()),
    };
    let ready = match admission {
        Ok(admission) => turns
            .select_login(queries, payer)?
            .map(|login| (admission, login))
            .ok_or_else(|| turn_error("login-required", "An agent login is required.")),
        Err(TurnAdmissionRefusal::PermissionDenied) => Err(turn_error(
            "permission-denied",
            "The starter needs member access to the project.",
        )),
        Err(TurnAdmissionRefusal::PlanRequired) => Err(turn_error(
            "plan-required",
            "Private projects require a Team plan.",
        )),
    };
    let (event, refusal) = match ready {
        Ok((admission, login)) => (
            turns.start(
                queries,
                &StartTurn {
                    _admission: admission,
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
            None,
        ),
        Err(error) => (lifecycle::turn_event(id, first, later), Some(error)),
    };
    if !queries.lock_agent_session(candidate.project, candidate.session)? {
        return Err(ApiError::internal(MissingSession));
    }
    turns.record_start(queries, candidate.session, at, event)?;
    if let Some(error) = refusal {
        queries.append_agent_session_event(candidate.session, at, &failed_end(id, error))?;
    }
    Ok(())
}

fn turn_error(code: &str, message: &str) -> TurnError {
    TurnError {
        code: code.to_owned(),
        message: message.to_owned(),
    }
}

fn failed_end(id: Uuid, error: TurnError) -> SessionEventKind {
    SessionEventKind::TurnEnd(TurnEndEvent {
        turn_id: id.to_string(),
        thread: None,
        state: TurnEndState::Failed,
        cause: None,
        duration_ms: 0,
        files: Vec::new(),
        omitted_file_count: 0,
        files_unavailable: true,
        error: Some(error),
        end_reason: None,
    })
}
