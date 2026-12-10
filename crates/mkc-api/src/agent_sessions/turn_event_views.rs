//! The closed REST shapes nested in session turn events.

use mkc_store_interface::agent_session_events::{
    SessionTool, ToolKind, ToolState, TurnEndCause, TurnEndReason, TurnEndState, TurnError,
    TurnFile, TurnFileChange,
};
use serde::Serialize;
use utoipa::ToSchema;

#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentSessionTool)]
pub(super) struct ToolView {
    id: String,
    name: String,
    kind: ToolKindView,
    target: String,
    state: ToolStateView,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = AgentSessionToolKind)]
enum ToolKindView {
    Read,
    Search,
    Create,
    Edit,
    Run,
    Computer,
    Other,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = AgentSessionToolState)]
enum ToolStateView {
    Running,
    Done,
    Stopped,
    Failed,
}

impl From<SessionTool> for ToolView {
    fn from(tool: SessionTool) -> Self {
        Self {
            id: tool.id,
            name: tool.name,
            kind: match tool.kind {
                ToolKind::Read => ToolKindView::Read,
                ToolKind::Search => ToolKindView::Search,
                ToolKind::Create => ToolKindView::Create,
                ToolKind::Edit => ToolKindView::Edit,
                ToolKind::Run => ToolKindView::Run,
                ToolKind::Computer => ToolKindView::Computer,
                ToolKind::Other => ToolKindView::Other,
            },
            target: tool.target,
            state: match tool.state {
                ToolState::Running => ToolStateView::Running,
                ToolState::Done => ToolStateView::Done,
                ToolState::Stopped => ToolStateView::Stopped,
                ToolState::Failed => ToolStateView::Failed,
            },
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = AgentSessionTurnState)]
pub(super) enum TurnEndStateView {
    Finished,
    Stopped,
    Failed,
}

impl From<TurnEndState> for TurnEndStateView {
    fn from(state: TurnEndState) -> Self {
        match state {
            TurnEndState::Finished => Self::Finished,
            TurnEndState::Stopped => Self::Stopped,
            TurnEndState::Failed => Self::Failed,
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentSessionTurnCause)]
pub(super) enum TurnEndCauseView {
    Member,
    TimeLimit,
    Minutes,
    Credits,
    Sandbox,
}

impl From<TurnEndCause> for TurnEndCauseView {
    fn from(cause: TurnEndCause) -> Self {
        match cause {
            TurnEndCause::Member => Self::Member,
            TurnEndCause::TimeLimit => Self::TimeLimit,
            TurnEndCause::Minutes => Self::Minutes,
            TurnEndCause::Credits => Self::Credits,
            TurnEndCause::Sandbox => Self::Sandbox,
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentSessionTurnFile)]
pub(super) struct TurnFileView {
    path: String,
    #[schema(required)]
    previous_path: Option<String>,
    change: TurnFileChangeView,
    #[schema(maximum = 9007199254740991.0)]
    added: u64,
    #[schema(maximum = 9007199254740991.0)]
    removed: u64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = AgentSessionTurnFileChange)]
enum TurnFileChangeView {
    Added,
    Modified,
    Deleted,
    Renamed,
    Untracked,
}

impl From<TurnFile> for TurnFileView {
    fn from(file: TurnFile) -> Self {
        Self {
            path: file.path,
            previous_path: file.previous_path,
            change: match file.change {
                TurnFileChange::Added => TurnFileChangeView::Added,
                TurnFileChange::Modified => TurnFileChangeView::Modified,
                TurnFileChange::Deleted => TurnFileChangeView::Deleted,
                TurnFileChange::Renamed => TurnFileChangeView::Renamed,
                TurnFileChange::Untracked => TurnFileChangeView::Untracked,
            },
            added: file.added,
            removed: file.removed,
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentSessionTurnError)]
pub(super) struct TurnErrorView {
    code: String,
    message: String,
}

impl From<TurnError> for TurnErrorView {
    fn from(error: TurnError) -> Self {
        Self {
            code: error.code,
            message: error.message,
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentSessionTurnEndReason)]
pub(super) enum TurnEndReasonView {
    BackgroundWorkLimit,
}

impl From<TurnEndReason> for TurnEndReasonView {
    fn from(reason: TurnEndReason) -> Self {
        match reason {
            TurnEndReason::BackgroundWorkLimit => Self::BackgroundWorkLimit,
        }
    }
}
