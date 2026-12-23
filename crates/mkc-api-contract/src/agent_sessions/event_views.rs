//! The tagged event view of a session's log, and the cause of a `sandbox` event.

use std::borrow::Cow;

use chrono::{DateTime, Utc};
use mkc_domain::values::{AgentEffort, AgentModel};
use serde::Serialize;
use utoipa::openapi::schema::AdditionalProperties;
use utoipa::openapi::{RefOr, Schema};
use utoipa::{PartialSchema, ToSchema};
use uuid::Uuid;

use super::attachments::AgentAttachmentView;
use super::context::AgentMessageContext;
use super::turn_event_views::{
    ToolView, TurnEndCauseView, TurnEndReasonView, TurnEndStateView, TurnErrorView, TurnFileView,
};
use super::views::Actor;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize)]
#[serde(transparent)]
pub struct AgentSessionEvent(pub EventFields);

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "kebab-case", deny_unknown_fields)]
pub enum EventFields {
    Message {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        actor: Actor,
        #[serde(rename = "messageId")]
        message_id: Uuid,
        body: String,
        /// Attachments in request order. An unattached message has an empty list.
        attachments: Vec<AgentAttachmentView>,
        /// The context of the message as its request gave it, or null.
        #[schema(required)]
        context: Option<Box<AgentMessageContext>>,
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

/// Why the branch's sandbox ended: `lost`, the removal of a paused sandbox,
/// or the cause of a failed start.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentSandboxCause)]
pub enum SandboxCause {
    Lost,
    Idle,
    BranchMerged,
    BranchDeleted,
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
