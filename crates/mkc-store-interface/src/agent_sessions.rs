//! Project-owned agent branches, sessions, their durable event log, and the tabs that each
//! reader hid.

use std::collections::HashSet;

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, ProjectId, UserId};
use mkc_domain::values::{AgentEffort, AgentModel, Plan, SessionAgent};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::agent_branch_list::AgentBranchKey;
use crate::agent_sandboxes::{BranchSandboxFact, SandboxEndCause};
use crate::agent_session_events::{
    ReplyEvent, SubagentEvent, TextEvent, ToolEvent, TurnEndEvent, TurnEvent,
};
use crate::connect_link::ServeState;
use crate::error::Result;

/// Historical member identity as recorded at the time of an action.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SessionActor {
    /// The account UUID.
    pub id: UserId,
    /// The account's display name when it acted.
    pub name: String,
}

/// A project branch shared by its sessions.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AgentBranch {
    /// Branch record UUID.
    pub id: Uuid,
    /// Owning project.
    pub project_id: ProjectId,
    /// Unique Git branch name within the project.
    pub name: String,
    /// Git branch from which this branch starts.
    pub start_branch: String,
    /// Member who created the branch.
    pub creator: SessionActor,
    /// Branch creation time.
    pub created_at: DateTime<Utc>,
}

/// An agent branch with the GitHub and sandbox facts that its read shows.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AgentBranchRead {
    /// The stored branch.
    pub branch: AgentBranch,
    /// Commits of the agent branch that its start branch lacks.
    pub commits: i64,
    /// Whether the newest tip that GitHub reported for the branch's name, in
    /// the project's linked repository, names a commit.
    pub on_github: bool,
    /// The branch's pull request in the linked repository, if it has one.
    pub pull_request: Option<BranchPullRequest>,
    /// The state of the branch's current sandbox record.
    pub sandbox: BranchSandboxFact,
    /// The current link of the branch's current sandbox record, or none when the branch has no
    /// record that has not ended or the record has no link.
    pub sandbox_link: Option<BranchSandboxLink>,
}

/// The current link of a sandbox record: its link that no exchange replaced.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BranchSandboxLink {
    /// The link ID, the `id` of the link's `connect-link` notices.
    pub id: Uuid,
    /// Whether the link is online.
    pub online: bool,
    /// Last serve report, or none before the link's first report.
    pub serve: Option<ServeState>,
}

/// The pull request that an agent branch's read shows.
///
/// Its head is the branch, and both its head and its base repository are the
/// project's linked repository. An open pull request comes first: the one
/// into the start branch, then the highest number. Without an open one, the
/// highest number comes.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BranchPullRequest {
    /// Repository-local pull request number.
    pub number: i64,
    /// Whether the pull request is open.
    pub open: bool,
    /// Whether the pull request was merged.
    pub merged: bool,
    /// The linked repository's current `owner/name`.
    pub repository: String,
}

/// The title and the first message of an agent branch's first session.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FirstSession {
    /// Model-generated session title, absent until the first turn names it.
    pub title: Option<String>,
    /// The text of the session's first message.
    pub message: Option<String>,
}

/// Session facts captured when a member starts it.
#[derive(Clone, Debug)]
pub struct SessionStart {
    /// Session UUID.
    pub id: Uuid,
    /// Owning project.
    pub project_id: ProjectId,
    /// Branch record on which the session runs.
    pub agent_branch_id: Uuid,
    /// Agent used by the session.
    pub agent: SessionAgent,
    /// Member who started the session.
    pub starter: SessionActor,
    /// Session start time.
    pub created_at: DateTime<Utc>,
}

/// Session state and the latest committed position in its event log.
#[derive(Clone, Debug)]
pub struct AgentSession {
    /// Facts set at start.
    pub start: SessionStart,
    /// Current name of the session's agent branch.
    pub branch: String,
    /// Session title, absent until the title job names the session from its first message.
    pub title: Option<String>,
    /// Last committed event sequence, or zero for an empty log.
    pub last_sequence: i64,
    /// The session's running turn or waiting work at the time of the read.
    pub activity: SessionActivity,
    /// The login of the newest stored turn, absent before any turn starts on a login.
    pub latest_turn_login_id: Option<String>,
}

/// The activity of an agent session at the time of a read.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SessionActivity {
    /// No running turn or waiting message.
    Idle,
    /// A message waits for a turn.
    Waiting,
    /// A turn runs.
    Running,
    /// A turn runs with a stop cause.
    Stopping,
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
        /// The model selected when the starter sent the message.
        model: AgentModel,
        /// The effort selected when the starter sent the message.
        effort: AgentEffort,
    },
    /// A stop from the starter.
    Stop {
        /// The member who stopped the turn.
        actor: SessionActor,
    },
    /// The end of the branch's sandbox. It has no actor and is not a message.
    Sandbox {
        /// Why the sandbox ended.
        cause: SandboxEndCause,
    },
    /// A turn queued to start.
    Turn(TurnEvent),
    /// Part of a streamed reply.
    Text(TextEvent),
    /// A complete reply.
    Reply(ReplyEvent),
    /// A tool step.
    Tool(ToolEvent),
    /// A child thread started.
    Subagent(SubagentEvent),
    /// A turn ended.
    TurnEnd(TurnEndEvent),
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

/// Branch and session queries used inside the caller's transaction.
#[unimock::unimock(api = AgentSessionsMock)]
pub trait AgentSessions {
    /// Lock the workspace row and read its plan before a start.
    fn lock_agent_session_plan(&mut self, workspace: OrganizationId) -> Result<Option<Plan>>;
    /// Insert a branch, returning false when its name already exists in the project.
    fn insert_agent_branch(&mut self, branch: &AgentBranch) -> Result<bool>;
    /// Check whether a branch of the project has the name.
    fn agent_branch_name_exists(&mut self, project: ProjectId, name: &str) -> Result<bool>;
    /// Read a branch by project and ID.
    fn agent_branch(&mut self, project: ProjectId, id: Uuid) -> Result<Option<AgentBranch>>;
    /// Read a branch by project and ID, with the GitHub facts of its read.
    fn agent_branch_read(
        &mut self,
        project: ProjectId,
        id: Uuid,
    ) -> Result<Option<AgentBranchRead>>;
    /// Read a newest-first page of a project's branches with the same facts as the single read.
    fn agent_branches(
        &mut self,
        project: ProjectId,
        after: Option<AgentBranchKey>,
        limit: i64,
    ) -> Result<Vec<AgentBranchRead>>;
    /// Read the oldest session of a branch, with its title and first message.
    fn first_agent_session(&mut self, branch: Uuid) -> Result<Option<FirstSession>>;
    /// Insert a session with an empty event log. The caller adds its first message atomically.
    fn insert_agent_session(&mut self, start: &SessionStart) -> Result<()>;
    /// Read a session by project and ID.
    fn agent_session(&mut self, project: ProjectId, id: Uuid) -> Result<Option<AgentSession>>;
    /// Lock a session by project and ID. Return true if the session exists.
    fn lock_agent_session(&mut self, project: ProjectId, id: Uuid) -> Result<bool>;
    /// Read one newest-first page for an agent branch's name.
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
    /// Claim the oldest session with no title whose title claim is absent or ended at `now`,
    /// and hold it until `until`. Return none when no session waits for a title.
    fn claim_agent_session_title(
        &mut self,
        now: DateTime<Utc>,
        until: DateTime<Utc>,
    ) -> Result<Option<Uuid>>;
    /// Read the text of a session's first message, the event of sequence one.
    fn agent_session_first_message(&mut self, id: Uuid) -> Result<Option<String>>;
    /// Set the title of a session that has none. Return false when it already has one.
    fn set_agent_session_title(&mut self, id: Uuid, title: &str) -> Result<bool>;
    /// Allocate the next sequence and insert an event and its message, if any.
    fn append_agent_session_event(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        kind: &SessionEventKind,
    ) -> Result<SessionEvent>;
    /// Hide a session's tab for one reader. A tab that is already hidden keeps its first time.
    fn hide_agent_session_tab(
        &mut self,
        reader: UserId,
        session: Uuid,
        at: DateTime<Utc>,
    ) -> Result<()>;
    /// Show a session's tab again for one reader. A tab that is not hidden stays shown.
    fn show_agent_session_tab(&mut self, reader: UserId, session: Uuid) -> Result<()>;
    /// Return the sessions, of those given, whose tab the reader hid.
    fn hidden_agent_session_tabs(
        &mut self,
        reader: UserId,
        sessions: &[Uuid],
    ) -> Result<HashSet<Uuid>>;
}
