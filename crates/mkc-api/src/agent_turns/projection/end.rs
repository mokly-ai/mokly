//! Map the receiver's first end to the session's end payload.

use mkc_store_interface::agent_session_events::{
    TurnEndEvent, TurnEndReason, TurnEndState, TurnError, TurnFile, TurnFileChange,
};
use runner_protocol::events::BuiltinEvent;
use runner_protocol::files::reports::{ChangeKind, TurnChangedFile};
use runner_protocol::ids::MessageId;
use runner_protocol::turn_events::{self, TurnContext};
use runner_receiver::StoredEvent;

use super::display::display_value;

pub(super) fn payload(
    turn: &TurnContext,
    thread: Option<String>,
    event: StoredEvent,
) -> Option<(TurnEndEvent, Vec<MessageId>)> {
    let mut end = TurnEndEvent {
        turn_id: turn.turn_id.as_str().to_owned(),
        thread,
        cause: None,
        state: TurnEndState::Failed,
        duration_ms: 0,
        files: Vec::new(),
        omitted_file_count: 0,
        files_unavailable: true,
        error: None,
        end_reason: None,
    };
    let consumed = match event {
        StoredEvent::Builtin(event) => match event.event {
            BuiltinEvent::TurnCompleted(completed) => {
                end.state = match completed.state {
                    turn_events::TurnEndState::Finished => TurnEndState::Finished,
                    turn_events::TurnEndState::Stopped => TurnEndState::Stopped,
                };
                end.duration_ms = completed.duration_ms.get();
                end.files = completed.files.into_iter().map(file).collect();
                end.omitted_file_count = completed.omitted_file_count.get();
                end.files_unavailable = completed.files_unavailable.is_some();
                end.end_reason = completed.end_reason.map(|reason| match reason {
                    turn_events::TurnEndReason::BackgroundWorkLimit => {
                        TurnEndReason::BackgroundWorkLimit
                    }
                });
                completed.user_message_ids
            }
            BuiltinEvent::TurnFailed(failed) => {
                end.duration_ms = failed.duration_ms.get();
                end.error = Some(TurnError {
                    code: failed.error.code.as_str().to_owned(),
                    message: failed.error.message,
                });
                failed.user_message_ids
            }
            _ => return None,
        },
        StoredEvent::Refused(_) => {
            end.error = Some(TurnError {
                code: "end-refused".to_owned(),
                message: "The runner's end event was refused.".to_owned(),
            });
            Vec::new()
        }
        StoredEvent::Extension(_) => return None,
    };
    Some((end, consumed))
}

fn file(changed: TurnChangedFile) -> TurnFile {
    let file = changed.file;
    let change = match file.change {
        ChangeKind::Added => TurnFileChange::Added,
        ChangeKind::Modified => TurnFileChange::Modified,
        ChangeKind::Deleted => TurnFileChange::Deleted,
        ChangeKind::Renamed => TurnFileChange::Renamed,
        ChangeKind::Untracked => TurnFileChange::Untracked,
    };
    TurnFile {
        path: display_value(file.path, file.display_path),
        previous_path: file
            .previous_path
            .map(|path| display_value(path, file.previous_display_path)),
        change,
        added: file.added.get(),
        removed: file.removed.get(),
    }
}
