//! REST session, actor, and tagged event views.

use std::borrow::Cow;

use chrono::{DateTime, Utc};
use mkc_domain::ids::{ProjectId, PublicationId, UserId};
use mkc_store_interface::agent_sessions::{
    AgentSession, SessionActor, SessionAgent, SessionEndCause, SessionEvent, SessionEventKind,
};
use serde::Serialize;
use utoipa::openapi::schema::AdditionalProperties;
use utoipa::openapi::{RefOr, Schema};
use utoipa::{PartialSchema, ToSchema};
use uuid::Uuid;

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentSession)]
pub(crate) struct AgentSessionView {
    pub(super) id: Uuid,
    #[schema(inline, format = Uuid)]
    pub(super) project_id: ProjectId,
    pub(super) branch: String,
    #[schema(pattern = "^([0-9a-f]{40}|[0-9a-f]{64})$")]
    pub(super) start_commit: String,
    #[schema(inline, format = Uuid)]
    pub(super) start_publication_id: PublicationId,
    pub(super) agent: SessionAgent,
    pub(super) starter: Actor,
    pub(super) created_at: DateTime<Utc>,
    #[schema(required)]
    pub(super) ended_at: Option<DateTime<Utc>>,
    #[schema(required)]
    pub(super) end_cause: Option<SessionEndCause>,
    #[schema(required)]
    pub(super) ended_by: Option<Actor>,
    #[schema(minimum = 0, maximum = 9007199254740991.0)]
    pub(super) last_sequence: i64,
}

impl From<AgentSession> for AgentSessionView {
    fn from(row: AgentSession) -> Self {
        Self {
            id: row.start.id,
            project_id: row.start.project_id,
            branch: row.start.branch,
            start_commit: row.start.start_commit,
            start_publication_id: row.start.start_publication_id,
            agent: row.start.agent,
            starter: row.start.starter.into(),
            created_at: row.start.created_at,
            ended_at: row.end.as_ref().map(|end| end.at),
            end_cause: row.end.as_ref().map(|end| end.cause),
            ended_by: row.end.and_then(|end| end.actor).map(Into::into),
            last_sequence: row.last_sequence,
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentSessionActor)]
pub(super) struct Actor {
    #[schema(inline, format = Uuid)]
    id: UserId,
    name: String,
}

impl From<SessionActor> for Actor {
    fn from(actor: SessionActor) -> Self {
        Self {
            id: actor.id,
            name: actor.name,
        }
    }
}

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
    End {
        #[schema(minimum = 1, maximum = 9007199254740991.0)]
        sequence: i64,
        #[serde(rename = "createdAt")]
        created_at: DateTime<Utc>,
        #[schema(required)]
        actor: Option<Actor>,
        cause: SessionEndCause,
    },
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
            SessionEventKind::End { actor, cause } => EventFields::End {
                sequence,
                created_at,
                actor: actor.map(Into::into),
                cause,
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

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct AgentSessionEventPage {
    #[schema(max_items = 100)]
    pub(super) items: Vec<AgentSessionEvent>,
    #[schema(minimum = 0, maximum = 9007199254740991.0)]
    pub(super) next_after: i64,
    pub(super) has_more: bool,
}
