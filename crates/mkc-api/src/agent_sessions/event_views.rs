//! The tagged event view of a session's log, and the cause of a `sandbox` event.

use std::borrow::Cow;

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use mkc_store_interface::agent_sessions::{SessionEvent, SessionEventKind};
use serde::Serialize;
use utoipa::openapi::schema::AdditionalProperties;
use utoipa::openapi::{RefOr, Schema};
use utoipa::{PartialSchema, ToSchema};
use uuid::Uuid;

use super::views::Actor;

#[derive(Debug, Serialize)]
#[serde(transparent)]
pub(crate) struct AgentSessionEvent(EventFields);

#[derive(Debug, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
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
