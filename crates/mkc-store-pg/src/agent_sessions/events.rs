//! Session event sequencing and joined message bodies.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Bytea, Nullable, Text, Timestamptz};
use mkc_db::schema::agent_sessions::{
    agent_session_events, agent_session_messages, agent_sessions,
};
use mkc_store_interface::agent_sessions::{SessionActor, SessionEvent, SessionEventKind};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

use super::row::InvalidRecord;

#[derive(QueryableByName)]
struct Row {
    #[diesel(sql_type = BigInt)]
    sequence: i64,
    #[diesel(sql_type = Timestamptz)]
    created_at: DateTime<Utc>,
    #[diesel(sql_type = Text)]
    kind: String,
    #[diesel(sql_type = sql_types::Uuid)]
    actor_id: Uuid,
    #[diesel(sql_type = Text)]
    actor_name: String,
    #[diesel(sql_type = Nullable<sql_types::Uuid>)]
    message_id: Option<Uuid>,
    #[diesel(sql_type = Nullable<Bytea>)]
    body: Option<Vec<u8>>,
}

impl Row {
    fn dto(self) -> Result<SessionEvent> {
        let actor = SessionActor {
            id: self.actor_id.into(),
            name: self.actor_name,
        };
        let kind = match (self.kind.as_str(), actor, self.message_id, self.body) {
            ("message", actor, Some(message_id), Some(body)) => SessionEventKind::Message {
                actor,
                message_id,
                body: String::from_utf8(body).context("decode agent session message")?,
            },
            ("stop", actor, None, None) => SessionEventKind::Stop { actor },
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
        "SELECT e.sequence, e.created_at, e.kind, e.actor_id, e.actor_name, e.message_id, m.body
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

pub(super) fn can_stop(queries: &mut PgQueries<'_>, id: Uuid) -> Result<bool> {
    Ok(agent_session_events::table
        .filter(agent_session_events::session_id.eq(id))
        .filter(agent_session_events::kind.eq_any(["message", "stop"]))
        .order(agent_session_events::sequence.desc())
        .select(agent_session_events::kind)
        .first::<String>(queries.connection)
        .optional()
        .context("read latest agent message or stop")?
        .as_deref()
        == Some("message"))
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
    let (tag, actor, message_id) = match kind {
        SessionEventKind::Message {
            actor,
            message_id,
            body,
        } => {
            diesel::insert_into(agent_session_messages::table)
                .values((
                    agent_session_messages::session_id.eq(id),
                    agent_session_messages::id.eq(*message_id),
                    agent_session_messages::body.eq(body.as_bytes()),
                ))
                .execute(queries.connection)
                .context("insert agent session message")?;
            ("message", actor, Some(*message_id))
        }
        SessionEventKind::Stop { actor } => ("stop", actor, None),
    };
    let created_at = diesel::insert_into(agent_session_events::table)
        .values((
            agent_session_events::session_id.eq(id),
            agent_session_events::sequence.eq(sequence),
            agent_session_events::created_at.eq(at),
            agent_session_events::kind.eq(tag),
            agent_session_events::actor_id.eq(actor.id.0),
            agent_session_events::actor_name.eq(&actor.name),
            agent_session_events::message_id.eq(message_id),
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
