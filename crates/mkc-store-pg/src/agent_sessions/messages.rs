//! Read, assign and drop waiting messages in the session's transaction.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, Array, Bool, Nullable, Timestamptz};
use mkc_db::schema::agent_sessions::{
    agent_session_events, agent_session_messages, agent_sessions,
};
use mkc_store_interface::agent_session_events::TurnEndState;
use mkc_store_interface::agent_session_messages::{
    AgentDispatchCandidate, AgentSessionMessages, SessionMessage, UnconsumedMessages,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

#[derive(QueryableByName)]
struct DispatchRow {
    #[diesel(sql_type = sql_types::Uuid)]
    organization_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    project_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    branch_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    sandbox_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    session_id: Uuid,
}

impl AgentSessionMessages for PgQueries<'_> {
    fn agent_dispatch_candidates(
        &mut self,
        at: DateTime<Utc>,
    ) -> Result<Vec<AgentDispatchCandidate>> {
        Ok(diesel::sql_query(include_str!("dispatch.sql"))
            .bind::<Timestamptz, _>(at)
            .load::<DispatchRow>(self.connection)
            .context("read sessions ready to dispatch")?
            .into_iter()
            .map(|row| AgentDispatchCandidate {
                workspace: row.organization_id.into(),
                project: row.project_id.into(),
                branch: row.branch_id,
                sandbox: row.sandbox_id,
                session: row.session_id,
            })
            .collect())
    }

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

    fn settle_agent_turn_messages(
        &mut self,
        session: Uuid,
        turn: Uuid,
        unconsumed: UnconsumedMessages<'_>,
        at: DateTime<Utc>,
    ) -> Result<usize> {
        let (message, consumed, can_wait) = match unconsumed {
            UnconsumedMessages::Ended { consumed, state } => {
                (None, consumed, state == TurnEndState::Finished)
            }
            UnconsumedMessages::Refused(message) => (Some(message), &[][..], true),
        };
        diesel::sql_query(
            "UPDATE agent_session_messages m SET turn_id = NULL,
                 dropped_at = CASE WHEN $5 AND t.stop_cause IS NULL AND s.state <> 'ended'
                                   THEN NULL ELSE $6 END
             FROM agent_turns t JOIN agent_branch_sandboxes s ON s.id = t.sandbox_id
             WHERE t.id = $2 AND t.session_id = $1
               AND m.session_id = t.session_id AND m.turn_id = t.id AND m.dropped_at IS NULL
               AND ($3 IS NULL OR m.id = $3) AND m.id <> ALL($4)",
        )
        .bind::<sql_types::Uuid, _>(session)
        .bind::<sql_types::Uuid, _>(turn)
        .bind::<Nullable<sql_types::Uuid>, _>(message)
        .bind::<Array<sql_types::Uuid>, _>(consumed)
        .bind::<Bool, _>(can_wait)
        .bind::<Timestamptz, _>(at)
        .execute(self.connection)
        .context("settle the turn's unused messages")
    }

    fn lock_agent_branch_sessions(&mut self, branches: &[Uuid]) -> Result<Vec<Uuid>> {
        agent_sessions::table
            .filter(agent_sessions::agent_branch_id.eq_any(branches))
            .order(agent_sessions::id)
            .select(agent_sessions::id)
            .for_update()
            .load::<Uuid>(self.connection)
            .context("lock the sessions of the agent branches")
    }

    fn drop_waiting_agent_branch_messages(
        &mut self,
        branch: Uuid,
        at: DateTime<Utc>,
    ) -> Result<usize> {
        let sessions = self.lock_agent_branch_sessions(&[branch])?;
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
