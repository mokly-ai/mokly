//! Session event sequencing and joined message bodies. A `sandbox` event has no actor and a
//! cause.

use chrono::{DateTime, Utc};
use diesel::dsl::sql;
use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Bytea, Jsonb, Nullable, Text, Timestamptz};
use mkc_db::schema::agent_sessions::{
    agent_session_events, agent_session_messages, agent_sessions,
};
use mkc_store_interface::agent_sessions::{SessionActor, SessionEvent, SessionEventKind};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use uuid::Uuid;

use crate::agent_sandboxes::columns::{cause, cause_column};
use crate::queries::PgQueries;

use super::event_payloads;
use super::row::InvalidRecord;

#[derive(QueryableByName)]
struct Row {
    #[diesel(sql_type = BigInt)]
    sequence: i64,
    #[diesel(sql_type = Timestamptz)]
    created_at: DateTime<Utc>,
    #[diesel(sql_type = Text)]
    kind: String,
    #[diesel(sql_type = Nullable<sql_types::Uuid>)]
    actor_id: Option<Uuid>,
    #[diesel(sql_type = Nullable<Text>)]
    actor_name: Option<String>,
    #[diesel(sql_type = Nullable<sql_types::Uuid>)]
    message_id: Option<Uuid>,
    #[diesel(sql_type = Nullable<Bytea>)]
    body: Option<Vec<u8>>,
    #[diesel(sql_type = Nullable<Text>)]
    sandbox_cause: Option<String>,
    #[diesel(sql_type = Nullable<Text>)]
    model: Option<String>,
    #[diesel(sql_type = Nullable<Text>)]
    effort: Option<String>,
    #[diesel(sql_type = Nullable<Text>)]
    data: Option<String>,
}

impl Row {
    fn dto(self) -> Result<SessionEvent> {
        let actor = match (self.actor_id, self.actor_name) {
            (Some(id), Some(name)) => Some(SessionActor {
                id: id.into(),
                name,
            }),
            (None, None) => None,
            _ => return Err(Error::internal(InvalidRecord)),
        };
        let kind = match (
            self.kind.as_str(),
            actor,
            self.message_id,
            self.body,
            self.sandbox_cause,
            self.data,
        ) {
            ("message", Some(actor), Some(message_id), Some(body), None, None) => {
                SessionEventKind::Message {
                    actor,
                    message_id,
                    body: String::from_utf8(body).context("decode agent session message")?,
                    model: self
                        .model
                        .ok_or_else(|| Error::internal(InvalidRecord))?
                        .parse()
                        .context("decode agent message model")?,
                    effort: self
                        .effort
                        .ok_or_else(|| Error::internal(InvalidRecord))?
                        .parse()
                        .context("decode agent message effort")?,
                }
            }
            ("stop", Some(actor), None, None, None, None) => SessionEventKind::Stop { actor },
            ("sandbox", None, None, None, Some(value), None) => SessionEventKind::Sandbox {
                cause: cause(&value)?,
            },
            (tag, None, None, None, None, Some(data)) => event_payloads::decode(tag, &data)?,
            _ => return Err(Error::internal(InvalidRecord)),
        };
        Ok(SessionEvent {
            sequence: self.sequence,
            created_at: self.created_at,
            kind,
        })
    }
}

pub(super) fn list(
    queries: &mut PgQueries<'_>,
    id: Uuid,
    after: i64,
    limit: i64,
) -> Result<Vec<SessionEvent>> {
    diesel::sql_query(
        "SELECT e.sequence, e.created_at, e.kind, e.actor_id, e.actor_name, e.message_id, m.body,
                e.sandbox_cause, m.model, m.effort,
                CASE jsonb_typeof(e.data)
                    WHEN 'string' THEN e.data #>> '{}'
                    ELSE e.data::text
                END AS data
         FROM agent_session_events e
         LEFT JOIN agent_session_messages m ON m.session_id = e.session_id AND m.id = e.message_id
         WHERE e.session_id = $1 AND e.sequence > $2
         ORDER BY e.sequence LIMIT $3",
    )
    .bind::<sql_types::Uuid, _>(id)
    .bind::<BigInt, _>(after)
    .bind::<BigInt, _>(limit)
    .load::<Row>(queries.connection)
    .context("read agent session event window")?
    .into_iter()
    .map(Row::dto)
    .collect()
}

pub(super) fn append(
    queries: &mut PgQueries<'_>,
    id: Uuid,
    at: DateTime<Utc>,
    kind: &SessionEventKind,
) -> Result<SessionEvent> {
    let sequence = diesel::update(agent_sessions::table.find(id))
        .set(agent_sessions::last_sequence.eq(agent_sessions::last_sequence + 1))
        .returning(agent_sessions::last_sequence)
        .get_result::<i64>(queries.connection)
        .context("allocate agent session event sequence")?;
    let (tag, actor, message_id, sandbox_cause, data) = match kind {
        SessionEventKind::Message {
            actor,
            message_id,
            body,
            model,
            effort,
        } => {
            diesel::insert_into(agent_session_messages::table)
                .values((
                    agent_session_messages::session_id.eq(id),
                    agent_session_messages::id.eq(*message_id),
                    agent_session_messages::body.eq(body.as_bytes()),
                    agent_session_messages::model.eq(model.as_str()),
                    agent_session_messages::effort.eq(effort.as_str()),
                ))
                .execute(queries.connection)
                .context("insert agent session message")?;
            ("message", Some(actor), Some(*message_id), None, None)
        }
        SessionEventKind::Stop { actor } => ("stop", Some(actor), None, None, None),
        SessionEventKind::Sandbox { cause } => {
            ("sandbox", None, None, Some(cause_column(*cause)), None)
        }
        payload => {
            let (tag, data) = event_payloads::encode(payload)?;
            (tag, None, None, None, Some(data))
        }
    };
    let created_at = diesel::insert_into(agent_session_events::table)
        .values((
            agent_session_events::session_id.eq(id),
            agent_session_events::sequence.eq(sequence),
            agent_session_events::created_at.eq(at),
            agent_session_events::kind.eq(tag),
            agent_session_events::actor_id.eq(actor.map(|actor| actor.id.0)),
            agent_session_events::actor_name.eq(actor.map(|actor| actor.name.as_str())),
            agent_session_events::message_id.eq(message_id),
            agent_session_events::sandbox_cause.eq(sandbox_cause),
            agent_session_events::data.eq(sql::<Nullable<Jsonb>>("CAST(")
                .bind::<Nullable<Text>, _>(data)
                .sql(" AS jsonb)")),
        ))
        .returning(agent_session_events::created_at)
        .get_result::<DateTime<Utc>>(queries.connection)
        .context("insert agent session event")?;
    Ok(SessionEvent {
        sequence,
        created_at,
        kind: kind.clone(),
    })
}
