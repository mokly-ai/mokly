//! The composer choice and assignment of messages in a session.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, ProjectId};
use mkc_domain::values::{AgentEffort, AgentModel};
use uuid::Uuid;

use crate::agent_session_events::TurnEndState;
use crate::error::Result;

/// A member's message with the choice made in its composer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SessionMessage {
    /// The message UUID.
    pub id: Uuid,
    /// Its text.
    pub body: String,
    /// Model choice for a turn that takes this message first.
    pub model: AgentModel,
    /// Effort choice for a turn that takes this message first.
    pub effort: AgentEffort,
}

/// A session with waiting messages on a sandbox that can start a turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AgentDispatchCandidate {
    /// Workspace that the dispatcher locks first.
    pub workspace: OrganizationId,
    /// Project of the session.
    pub project: ProjectId,
    /// Agent branch of the waiting session.
    pub branch: Uuid,
    /// Current running sandbox record.
    pub sandbox: Uuid,
    /// Session with waiting work.
    pub session: Uuid,
}

/// Which messages the runner did not consume.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum UnconsumedMessages<'a> {
    /// All assignments except the messages named by the turn's end.
    Ended {
        /// The messages the runner consumed.
        consumed: &'a [Uuid],
        /// How the turn ended.
        state: TurnEndState,
    },
    /// A single assignment the runner refused as too late.
    Refused(Uuid),
}

/// Queued message queries used inside the caller's transaction.
#[unimock::unimock(api = AgentSessionMessagesMock)]
pub trait AgentSessionMessages {
    /// Sessions eligible to start a turn, oldest waiting message first.
    fn agent_dispatch_candidates(
        &mut self,
        at: DateTime<Utc>,
    ) -> Result<Vec<AgentDispatchCandidate>>;
    /// Read the messages whose turn and drop time are absent, in session event order.
    fn waiting_agent_session_messages(&mut self, session: Uuid) -> Result<Vec<SessionMessage>>;
    /// Assign the given waiting messages to the turn. Return how many were assigned.
    ///
    /// The caller holds the session row before assigning its messages.
    fn assign_agent_session_messages(
        &mut self,
        session: Uuid,
        messages: &[Uuid],
        turn: Uuid,
    ) -> Result<usize>;
    /// Settle assignments under the turn and session locks. Only an unused message of a
    /// finished turn or a late refusal can wait again, and only without a stop or record end.
    fn settle_agent_turn_messages(
        &mut self,
        session: Uuid,
        turn: Uuid,
        unconsumed: UnconsumedMessages<'_>,
        at: DateTime<Utc>,
    ) -> Result<usize>;
    /// Drop the session's waiting messages. Return how many were dropped.
    ///
    /// The caller holds the session row before dropping its messages.
    fn drop_waiting_agent_session_messages(
        &mut self,
        session: Uuid,
        at: DateTime<Utc>,
    ) -> Result<usize>;
    /// Lock the sessions of these branches in session ID order and return their IDs.
    fn lock_agent_branch_sessions(&mut self, branches: &[Uuid]) -> Result<Vec<Uuid>>;
    /// Lock all sessions of the branch in ID order, then drop their waiting messages.
    /// Return how many were dropped.
    fn drop_waiting_agent_branch_messages(
        &mut self,
        branch: Uuid,
        at: DateTime<Utc>,
    ) -> Result<usize>;
}
