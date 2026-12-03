//! Project-scoped agent sessions, actors, and their durable event log.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, ProjectId, PublicationId, UserId};
use mkc_domain::values::Plan;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::Result;
use crate::publication::PublicationState;

/// Agent selected at session start.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "openapi", derive(utoipa::ToSchema))]
pub enum SessionAgent {
    /// Claude.
    Claude,
    /// Codex.
    Codex,
}

/// Why a session ended.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "openapi", derive(utoipa::ToSchema))]
pub enum SessionEndCause {
    /// A member ended the session.
    Member,
    /// The session ended due to inactivity.
    Inactive,
}

/// Historical member identity as recorded at the time of an action.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SessionActor {
    /// The account UUID.
    pub id: UserId,
    /// The account's display name when it acted.
    pub name: String,
}

/// Session facts captured when a member starts it.
#[derive(Clone, Debug)]
pub struct SessionStart {
    /// Session UUID.
    pub id: Uuid,
    /// Owning project.
    pub project_id: ProjectId,
    /// Starting branch.
    pub branch: String,
    /// Full commit ID of the starting publication.
    pub start_commit: String,
    /// Starting publication UUID.
    pub start_publication_id: PublicationId,
    /// Selected agent.
    pub agent: SessionAgent,
    /// Member who started the session.
    pub starter: SessionActor,
    /// Session start time.
    pub created_at: DateTime<Utc>,
}

/// How a session ended, with the member when applicable.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SessionEnd {
    /// End time.
    pub at: DateTime<Utc>,
    /// Reason for the end.
    pub cause: SessionEndCause,
    /// Ending member, if the end was manual.
    pub actor: Option<SessionActor>,
}

/// Session state and the latest committed position in its event log.
#[derive(Clone, Debug)]
pub struct AgentSession {
    /// Facts set at start.
    pub start: SessionStart,
    /// End state, if the session has ended.
    pub end: Option<SessionEnd>,
    /// Last committed event sequence, or zero for an empty log.
    pub last_sequence: i64,
}

/// The complete descending sort key for a branch's session list.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SessionKey {
    /// Session start time.
    pub created_at: DateTime<Utc>,
    /// Session UUID to break ties.
    pub id: Uuid,
}

impl AgentSession {
    /// Return the key of this row for the next list page.
    pub fn key(&self) -> SessionKey {
        SessionKey {
            created_at: self.start.created_at,
            id: self.start.id,
        }
    }
}

/// A workspace's running sessions as seen by a particular member.
#[derive(Debug)]
pub struct RunningSessions {
    /// Every running session counts, including sessions on inaccessible projects.
    pub count: usize,
    /// Full rows for projects where the caller has member access.
    pub readable: Vec<AgentSession>,
}

/// Stored publication facts needed for session admission.
#[derive(Debug, PartialEq, Eq)]
pub struct SessionPublication {
    /// Publication lifecycle state.
    pub state: PublicationState,
    /// Observed PR head branch or the publication's branch.
    pub branch: Option<String>,
    /// Full head commit of the publication, if present.
    pub head_commit: Option<String>,
    /// Whether the publication's associated pull request comes from a fork.
    pub fork: bool,
}

/// Event data written with the session's next sequence.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SessionEventKind {
    /// A message from the starter.
    Message {
        /// The sending member.
        actor: SessionActor,
        /// The stored message UUID.
        message_id: Uuid,
        /// The message text.
        body: String,
    },
    /// A stop from the starter.
    Stop {
        /// The member who stopped the turn.
        actor: SessionActor,
    },
    /// A session end.
    End {
        /// The member who ended the session, if the end was manual.
        actor: Option<SessionActor>,
        /// The cause of the end.
        cause: SessionEndCause,
    },
}

/// A numbered record from an agent session's log.
#[derive(Debug, PartialEq, Eq)]
pub struct SessionEvent {
    /// Position in the log, starting at one.
    pub sequence: i64,
    /// Event time assigned by the server.
    pub created_at: DateTime<Utc>,
    /// Event kind and its data.
    pub kind: SessionEventKind,
}

/// Session records and queries used inside the caller's transaction.
#[unimock::unimock(api = AgentSessionsMock)]
pub trait AgentSessions {
    /// Lock the workspace row and read its plan before a start.
    fn lock_agent_session_plan(&mut self, workspace: OrganizationId) -> Result<Option<Plan>>;
    /// Read the starting publication in its owning project.
    fn agent_session_publication(
        &mut self,
        project: ProjectId,
        publication: PublicationId,
    ) -> Result<Option<SessionPublication>>;
    /// Count all running sessions and read those the caller may follow in the same snapshot.
    fn running_agent_sessions(
        &mut self,
        workspace: OrganizationId,
        reader: UserId,
    ) -> Result<RunningSessions>;
    /// Insert a session with an empty event log.
    fn insert_agent_session(&mut self, start: &SessionStart) -> Result<AgentSession>;
    /// Read a session by project and ID.
    fn agent_session(&mut self, project: ProjectId, id: Uuid) -> Result<Option<AgentSession>>;
    /// Lock a session by project and ID before authorizing or sequencing a write.
    fn lock_agent_session(&mut self, project: ProjectId, id: Uuid) -> Result<Option<AgentSession>>;
    /// Read one newest-first page for a branch.
    fn agent_sessions(
        &mut self,
        project: ProjectId,
        branch: &str,
        after: Option<SessionKey>,
        limit: i64,
    ) -> Result<Vec<AgentSession>>;
    /// Read event rows in order after the given sequence.
    fn agent_session_events(
        &mut self,
        id: Uuid,
        after: i64,
        limit: i64,
    ) -> Result<Vec<SessionEvent>>;
    /// Check whether the last message-or-stop event of a locked session is a message.
    fn agent_session_can_stop(&mut self, id: Uuid) -> Result<bool>;
    /// Allocate the next sequence and insert an event and its message, if any.
    fn append_agent_session_event(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        kind: &SessionEventKind,
    ) -> Result<SessionEvent>;
    /// Set the end fields on a locked session. The caller adds its end event in this transaction.
    fn finish_agent_session(&mut self, id: Uuid, end: &SessionEnd) -> Result<()>;
}
