//! The tagged event view of a session's log, and the cause of a `sandbox` event.

use std::borrow::Cow;

use chrono::{DateTime, Utc};
use mkc_domain::values::{AgentEffort, AgentModel};
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use mkc_store_interface::agent_sessions::{SessionEvent, SessionEventKind};
use serde::Serialize;
use utoipa::openapi::schema::AdditionalProperties;
use utoipa::openapi::{RefOr, Schema};
use utoipa::{PartialSchema, ToSchema};
use uuid::Uuid;

use super::turn_event_views::{
    ToolView, TurnEndCauseView, TurnEndReasonView, TurnEndStateView, TurnErrorView, TurnFileView,
};
use super::views::Actor;

#[derive(Debug, Serialize)]
#[serde(transparent)]
pub(crate) struct AgentSessionEvent(EventFields);

#[derive(Debug, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "kebab-case", deny_unknown_fields)]
enum EventFields {
    Message {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        actor: Actor,
        #[serde(rename = "messageId")]
        message_id: Uuid,
        body: String,
    },
    Stop {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        actor: Actor,
    },
    /// The end of the branch's sandbox. The event has no actor.
    Sandbox {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        cause: SandboxCause,
    },
    Turn {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        #[serde(rename = "turnId")]
        turn_id: Uuid,
        model: AgentModel,
        effort: AgentEffort,
        #[serde(rename = "messageIds")]
        message_ids: Vec<Uuid>,
    },
    Text {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        #[serde(rename = "turnId")]
        turn_id: String,
        #[schema(required)]
        thread: Option<String>,
        #[serde(rename = "messageId")]
        message_id: String,
        text: String,
    },
    Reply {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        #[serde(rename = "turnId")]
        turn_id: String,
        #[schema(required)]
        thread: Option<String>,
        #[serde(rename = "messageId")]
        message_id: String,
        text: String,
        answers: Vec<String>,
    },
    Tool {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        #[serde(rename = "turnId")]
        turn_id: String,
        #[schema(required)]
        thread: Option<String>,
        tool: ToolView,
    },
    Subagent {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        #[serde(rename = "turnId")]
        turn_id: String,
        thread: String,
        #[serde(rename = "parentThread")]
        #[schema(required)]
        parent_thread: Option<String>,
        #[schema(required)]
        description: Option<String>,
    },
    TurnEnd {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        #[serde(rename = "turnId")]
        turn_id: String,
        #[schema(required)]
        thread: Option<String>,
        state: TurnEndStateView,
        #[schema(required)]
        cause: Option<TurnEndCauseView>,
        #[serde(rename = "durationMs")]
        #[schema(maximum = 9007199254740991.0)]
        duration_ms: u64,
        files: Vec<TurnFileView>,
        #[serde(rename = "omittedFileCount")]
        #[schema(maximum = 9007199254740991.0)]
        omitted_file_count: u64,
        #[serde(rename = "filesUnavailable")]
        files_unavailable: bool,
        #[schema(required)]
        error: Option<TurnErrorView>,
        #[serde(rename = "endReason")]
        #[schema(required)]
        end_reason: Option<TurnEndReasonView>,
    },
}

/// Why the branch's sandbox ended: `lost`, or the cause of a failed start.
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentSandboxCause)]
pub(crate) enum SandboxCause {
    Lost,
    StartBranchMissing,
    CloneFailed,
    StartFailed,
    NoRepository,
    RepositoryNotSelected,
    InstallationMissing,
    InstallationSuspended,
    InstallationDisconnected,
    InstallationElsewhere,
}

impl From<SandboxEndCause> for SandboxCause {
    fn from(cause: SandboxEndCause) -> Self {
        match cause {
            SandboxEndCause::Lost => Self::Lost,
            SandboxEndCause::StartBranchMissing => Self::StartBranchMissing,
            SandboxEndCause::CloneFailed => Self::CloneFailed,
            SandboxEndCause::StartFailed => Self::StartFailed,
            SandboxEndCause::NoRepository => Self::NoRepository,
            SandboxEndCause::RepositoryNotSelected => Self::RepositoryNotSelected,
            SandboxEndCause::InstallationMissing => Self::InstallationMissing,
            SandboxEndCause::InstallationSuspended => Self::InstallationSuspended,
            SandboxEndCause::InstallationDisconnected => Self::InstallationDisconnected,
            SandboxEndCause::InstallationElsewhere => Self::InstallationElsewhere,
        }
    }
}

impl From<SessionEvent> for AgentSessionEvent {
    fn from(event: SessionEvent) -> Self {
        let SessionEvent {
            sequence,
            created_at,
            kind,
        } = event;
        Self(match kind {
            SessionEventKind::Message {
                actor,
                message_id,
                body,
                ..
            } => EventFields::Message {
                sequence,
                created_at,
                actor: actor.into(),
                message_id,
                body,
            },
            SessionEventKind::Stop { actor } => EventFields::Stop {
                sequence,
                created_at,
                actor: actor.into(),
            },
            SessionEventKind::Sandbox { cause } => EventFields::Sandbox {
                sequence,
                created_at,
                cause: cause.into(),
            },
            SessionEventKind::Turn(event) => EventFields::Turn {
                sequence,
                created_at,
                turn_id: event.turn_id,
                model: event.model,
                effort: event.effort,
                message_ids: event.message_ids,
            },
            SessionEventKind::Text(event) => EventFields::Text {
                sequence,
                created_at,
                turn_id: event.turn_id,
                thread: event.thread,
                message_id: event.message_id,
                text: event.text,
            },
            SessionEventKind::Reply(event) => EventFields::Reply {
                sequence,
                created_at,
                turn_id: event.turn_id,
                thread: event.thread,
                message_id: event.message_id,
                text: event.text,
                answers: event.answers,
            },
            SessionEventKind::Tool(event) => EventFields::Tool {
                sequence,
                created_at,
                turn_id: event.turn_id,
                thread: event.thread,
                tool: event.tool.into(),
            },
            SessionEventKind::Subagent(event) => EventFields::Subagent {
                sequence,
                created_at,
                turn_id: event.turn_id,
                thread: event.thread,
                parent_thread: event.parent_thread,
                description: event.description,
            },
            SessionEventKind::TurnEnd(event) => EventFields::TurnEnd {
                sequence,
                created_at,
                turn_id: event.turn_id,
                thread: event.thread,
                state: event.state.into(),
                cause: event.cause.map(Into::into),
                duration_ms: event.duration_ms,
                files: event.files.into_iter().map(Into::into).collect(),
                omitted_file_count: event.omitted_file_count,
                files_unavailable: event.files_unavailable,
                error: event.error.map(Into::into),
                end_reason: event.end_reason.map(Into::into),
            },
        })
    }
}

/// Utoipa leaves tagged enum variant properties open by default.
impl PartialSchema for AgentSessionEvent {
    fn schema() -> RefOr<Schema> {
        let mut schema = EventFields::schema();
        if let RefOr::T(Schema::OneOf(union)) = &mut schema {
            for variant in &mut union.items {
                if let RefOr::T(Schema::Object(object)) = variant {
                    object.additional_properties =
                        Some(Box::new(AdditionalProperties::FreeForm(false)));
                }
            }
        }
        schema
    }
}

impl ToSchema for AgentSessionEvent {
    fn name() -> Cow<'static, str> {
        Cow::Borrowed("AgentSessionEvent")
    }

    fn schemas(schemas: &mut Vec<(String, RefOr<Schema>)>) {
        EventFields::schemas(schemas);
    }
}
