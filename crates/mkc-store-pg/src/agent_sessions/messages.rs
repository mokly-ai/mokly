//! Read, assign and drop waiting messages in the session's transaction.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::{
    agent_session_events, agent_session_messages, agent_sessions,
};
use mkc_store_interface::agent_session_messages::{AgentSessionMessages, SessionMessage};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

impl AgentSessionMessages for PgQueries<'_> {
    fn waiting_agent_session_messages(&mut self, session: Uuid) -> Result<Vec<SessionMessage>> {
        agent_session_messages::table
            .inner_join(
                agent_session_events::table.on(agent_session_messages::session_id
                    .eq(agent_session_events::session_id)
                    .and(
                        agent_session_messages::id
                            .nullable()
                            .eq(agent_session_events::message_id),
                    )),
            )
            .filter(agent_session_messages::session_id.eq(session))
            .filter(agent_session_messages::turn_id.is_null())
            .filter(agent_session_messages::dropped_at.is_null())
            .order(agent_session_events::sequence)
            .select((
                agent_session_messages::id,
                agent_session_messages::body,
                agent_session_messages::model,
                agent_session_messages::effort,
            ))
            .load::<(Uuid, Vec<u8>, String, String)>(self.connection)
            .context("read waiting agent session messages")?
            .into_iter()
            .map(|(id, body, model, effort)| {
                Ok(SessionMessage {
                    id,
                    body: String::from_utf8(body).context("decode waiting message text")?,
                    model: model.parse().context("decode waiting message model")?,
                    effort: effort.parse().context("decode waiting message effort")?,
                })
            })
            .collect()
    }

    fn assign_agent_session_messages(
        &mut self,
        session: Uuid,
        messages: &[Uuid],
        turn: Uuid,
    ) -> Result<usize> {
        diesel::update(
            agent_session_messages::table
                .filter(agent_session_messages::session_id.eq(session))
                .filter(agent_session_messages::id.eq_any(messages))
                .filter(agent_session_messages::turn_id.is_null())
                .filter(agent_session_messages::dropped_at.is_null()),
        )
        .set(agent_session_messages::turn_id.eq(turn))
        .execute(self.connection)
        .context("assign waiting messages to an agent turn")
    }

    fn drop_waiting_agent_session_messages(
        &mut self,
        session: Uuid,
        at: DateTime<Utc>,
    ) -> Result<usize> {
        drop_waiting(self.connection, &[session], at)
    }

    fn drop_waiting_agent_branch_messages(
        &mut self,
        branch: Uuid,
        at: DateTime<Utc>,
    ) -> Result<usize> {
        let sessions = agent_sessions::table
            .filter(agent_sessions::agent_branch_id.eq(branch))
            .order(agent_sessions::id)
            .select(agent_sessions::id)
            .for_update()
            .load::<Uuid>(self.connection)
            .context("lock the branch's sessions before dropping messages")?;
        drop_waiting(self.connection, &sessions, at)
    }
}

fn drop_waiting(
    connection: &mut PgConnection,
    sessions: &[Uuid],
    at: DateTime<Utc>,
) -> Result<usize> {
    diesel::update(
        agent_session_messages::table
            .filter(agent_session_messages::session_id.eq_any(sessions))
            .filter(agent_session_messages::turn_id.is_null())
            .filter(agent_session_messages::dropped_at.is_null()),
    )
    .set(agent_session_messages::dropped_at.eq(at))
    .execute(connection)
    .context("drop waiting agent session messages")
}
