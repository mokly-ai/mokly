//! Mokly's durable payloads for the events of a session turn.

use mkc_domain::values::{AgentEffort, AgentModel};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::agent_turns::TurnStopCause;

/// The start of a turn and the messages that started it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TurnEvent {
    /// Mokly's turn ID.
    pub turn_id: Uuid,
    /// Model of the oldest waiting message.
    pub model: AgentModel,
    /// Effort of the oldest waiting message.
    pub effort: AgentEffort,
    /// Messages assigned when the turn starts, oldest first.
    pub message_ids: Vec<Uuid>,
}

/// A part of a reply as it streams.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TextEvent {
    /// ID of the main or child turn.
    pub turn_id: String,
    /// Child thread ID, absent for the session's own thread.
    pub thread: Option<String>,
    /// Message ID of the reply.
    pub message_id: String,
    /// The next part of the reply.
    pub text: String,
}

/// A whole reply.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReplyEvent {
    /// ID of the main or child turn.
    pub turn_id: String,
    /// Child thread ID, absent for the session's own thread.
    pub thread: Option<String>,
    /// Message ID of the reply.
    pub message_id: String,
    /// The complete reply text.
    pub text: String,
    /// The IDs of the messages that the reply answers.
    pub answers: Vec<String>,
}

/// A tool step of a main or child turn.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ToolEvent {
    /// ID of the main or child turn.
    pub turn_id: String,
    /// Child thread ID, absent for the session's own thread.
    pub thread: Option<String>,
    /// The tool step and its state.
    pub tool: SessionTool,
}

/// A tool step without its execution detail.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SessionTool {
    /// ID of the tool call.
    pub id: String,
    /// The agent's name for the tool.
    pub name: String,
    /// The category of the tool.
    pub kind: ToolKind,
    /// What the tool acts on.
    pub target: String,
    /// State of the tool call.
    pub state: ToolState,
}

/// Categories of tool steps in the log.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ToolKind {
    /// Read an item.
    Read,
    /// Find items.
    Search,
    /// Create an item.
    Create,
    /// Change an item.
    Edit,
    /// Run a command.
    Run,
    /// Use a computer.
    Computer,
    /// Perform another operation.
    Other,
}

/// The execution state of a tool step.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ToolState {
    /// The call is in progress.
    Running,
    /// The call finished.
    Done,
    /// The call stopped.
    Stopped,
    /// The call failed.
    Failed,
}

/// The announcement of a subagent thread.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SubagentEvent {
    /// ID of the turn of the parent thread.
    pub turn_id: String,
    /// The child thread ID.
    pub thread: String,
    /// Parent thread ID, absent when the parent is the session's own thread.
    pub parent_thread: Option<String>,
    /// The subagent's description, when available.
    pub description: Option<String>,
}

/// The first end of a main or child turn.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TurnEndEvent {
    /// ID of the main or child turn.
    pub turn_id: String,
    /// Child thread ID, absent for the session's own thread.
    pub thread: Option<String>,
    /// Outcome of the turn.
    pub state: TurnEndState,
    /// Why the turn stopped, when known.
    pub cause: Option<TurnEndCause>,
    /// Duration in milliseconds.
    pub duration_ms: u64,
    /// Files that the turn changed.
    pub files: Vec<TurnFile>,
    /// The number of changed files that the report omitted.
    pub omitted_file_count: u64,
    /// Whether the runner could supply a file report.
    pub files_unavailable: bool,
    /// The diagnostic of a failed turn, when available.
    pub error: Option<TurnError>,
    /// A reason given by the runner for the end.
    pub end_reason: Option<TurnEndReason>,
}

/// Outcome of a turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TurnEndState {
    /// Normal completion.
    Finished,
    /// The turn stopped.
    Stopped,
    /// The turn failed.
    Failed,
}

/// What stopped a turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TurnEndCause {
    /// Its starter asked to stop it.
    Member,
    /// It reached the turn time limit.
    TimeLimit,
    /// The workspace ran out of sandbox minutes.
    Minutes,
    /// The turn ran out of Mokly credits.
    Credits,
    /// The sandbox record ended.
    Sandbox,
}

impl From<TurnStopCause> for TurnEndCause {
    fn from(cause: TurnStopCause) -> Self {
        match cause {
            TurnStopCause::Member => Self::Member,
            TurnStopCause::TimeLimit => Self::TimeLimit,
            TurnStopCause::Minutes => Self::Minutes,
            TurnStopCause::Credits => Self::Credits,
        }
    }
}

/// One changed file of a turn.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TurnFile {
    /// Display path relative to the checkout.
    pub path: String,
    /// The display path of a renamed file before the rename.
    pub previous_path: Option<String>,
    /// The change to the file.
    pub change: TurnFileChange,
    /// Number of added lines.
    pub added: u64,
    /// Number of removed lines.
    pub removed: u64,
}

/// The change that a turn made to a file.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TurnFileChange {
    /// A new tracked file.
    Added,
    /// Changes to a tracked file.
    Modified,
    /// A file removed from the checkout.
    Deleted,
    /// A file moved to a different path.
    Renamed,
    /// A new file that Git does not track.
    Untracked,
}

/// The diagnostic of a failed turn.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TurnError {
    /// Stable diagnostic code.
    pub code: String,
    /// The diagnostic message.
    pub message: String,
}

/// A reason given by the runner for the end of a turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TurnEndReason {
    /// The runner reached its bound on background work.
    BackgroundWorkLimit,
}
