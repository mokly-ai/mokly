//! Session payloads for replies, text and tools.

use mkc_store_interface::agent_session_events::{
    ReplyEvent, SessionTool, TextEvent, ToolEvent, ToolKind, ToolState,
};
use mkc_store_interface::agent_sessions::SessionEventKind;
use runner_protocol::tool_details::{self, AgentTool, ToolUpdated};
use runner_protocol::turn_events::{AssistantCompleted, AssistantDelta};

use super::LogEvent;

pub(super) fn text(delta: AssistantDelta, thread: Option<String>) -> SessionEventKind {
    SessionEventKind::Text(TextEvent {
        turn_id: delta.turn.turn_id.as_str().to_owned(),
        thread,
        message_id: delta.message_id.as_str().to_owned(),
        text: delta.text,
    })
}

pub(super) fn reply(completed: AssistantCompleted, thread: Option<String>) -> SessionEventKind {
    SessionEventKind::Reply(ReplyEvent {
        turn_id: completed.turn.turn_id.as_str().to_owned(),
        thread,
        message_id: completed.message_id.as_str().to_owned(),
        text: completed.text,
        answers: completed
            .user_message_ids
            .iter()
            .map(|id| id.as_str().to_owned())
            .collect(),
    })
}

pub(super) fn tool(update: ToolUpdated, thread: Option<String>) -> SessionEventKind {
    let AgentTool {
        id,
        name,
        kind,
        target,
        state,
        ..
    } = update.tool;
    let kind = match kind {
        tool_details::ToolKind::Read => ToolKind::Read,
        tool_details::ToolKind::Search => ToolKind::Search,
        tool_details::ToolKind::Create => ToolKind::Create,
        tool_details::ToolKind::Edit => ToolKind::Edit,
        tool_details::ToolKind::Run => ToolKind::Run,
        tool_details::ToolKind::Computer => ToolKind::Computer,
        tool_details::ToolKind::Other => ToolKind::Other,
    };
    let state = match state {
        tool_details::ToolState::Running => ToolState::Running,
        tool_details::ToolState::Done => ToolState::Done,
        tool_details::ToolState::Stopped => ToolState::Stopped,
        tool_details::ToolState::Failed => ToolState::Failed,
    };
    SessionEventKind::Tool(ToolEvent {
        turn_id: update.turn.turn_id.as_str().to_owned(),
        thread,
        tool: SessionTool {
            id: id.as_str().to_owned(),
            name,
            kind,
            target,
            state,
        },
    })
}

/// Combine adjacent events from the same reply or tool in a batch.
pub(super) fn merge(previous: &mut LogEvent, next: &LogEvent) -> bool {
    if previous.owner != next.owner {
        return false;
    }
    match (&mut previous.kind, &next.kind) {
        (SessionEventKind::Text(left), SessionEventKind::Text(right))
            if left.thread == right.thread
                && left.turn_id == right.turn_id
                && left.message_id == right.message_id =>
        {
            left.text.push_str(&right.text);
        }
        (SessionEventKind::Tool(left), SessionEventKind::Tool(right))
            if left.thread == right.thread
                && left.turn_id == right.turn_id
                && left.tool.id == right.tool.id =>
        {
            left.tool.clone_from(&right.tool);
        }
        _ => return false,
    }
    true
}
