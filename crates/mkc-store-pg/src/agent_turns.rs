//! Postgres queries for durable model-gateway turn tokens.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types;
use mkc_db::schema::agent_sessions::agent_turns;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::agent_turns::{AgentTurnPayer, AgentTurns, NewAgentTurn};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

/// The payer of a turn, read across the schema modules of sessions and projects.
const READ_PAYER: &str = "SELECT p.organization_id, s.starter_id FROM agent_turns t
    JOIN agent_sessions s ON s.id = t.session_id
    JOIN projects p ON p.id = s.project_id
    WHERE t.id = $1";

/// One row of `READ_PAYER`.
#[derive(QueryableByName)]
struct PayerRow {
    #[diesel(sql_type = sql_types::Uuid)]
    organization_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    starter_id: Uuid,
}

impl AgentTurns for PgQueries<'_> {
    fn insert_agent_turn(&mut self, turn: &NewAgentTurn) -> Result<()> {
        diesel::insert_into(agent_turns::table)
            .values((
                agent_turns::id.eq(turn.id),
                agent_turns::session_id.eq(turn.session_id),
                agent_turns::login_id.eq(&turn.login_id),
                agent_turns::token_digest.eq(&turn.token_digest),
                agent_turns::started_at.eq(turn.started_at),
                agent_turns::expires_at.eq(turn.expires_at),
                agent_turns::github_grant_id.eq(turn.github_grant_id),
            ))
            .execute(self.connection)
            .context("insert agent turn")?;
        Ok(())
    }

    fn agent_turn_permits(&mut self, id: Uuid, token_digest: &str) -> Result<bool> {
        agent_turns::table
            .filter(agent_turns::id.eq(id))
            .filter(agent_turns::token_digest.eq(token_digest))
            .filter(agent_turns::revoked_at.is_null())
            .filter(agent_turns::ended_at.is_null())
            .select(agent_turns::id)
            .first::<Uuid>(self.connection)
            .optional()
            .context("check agent turn permit")
            .map(|row| row.is_some())
    }

    fn agent_turn_payer(&mut self, id: Uuid) -> Result<Option<AgentTurnPayer>> {
        let row = diesel::sql_query(READ_PAYER)
            .bind::<sql_types::Uuid, _>(id)
            .get_result::<PayerRow>(self.connection)
            .optional()
            .context("read agent turn payer")?;
        Ok(row.map(|row| AgentTurnPayer {
            workspace: OrganizationId(row.organization_id),
            starter: UserId(row.starter_id),
        }))
    }

    fn revoke_agent_turn(&mut self, id: Uuid, token_digest: &str, at: DateTime<Utc>) -> Result<()> {
        diesel::update(
            agent_turns::table
                .filter(agent_turns::id.eq(id))
                .filter(agent_turns::token_digest.eq(token_digest))
                .filter(agent_turns::revoked_at.is_null()),
        )
        .set(agent_turns::revoked_at.eq(at))
        .execute(self.connection)
        .context("revoke agent turn")?;
        Ok(())
    }

    fn end_agent_turn(&mut self, id: Uuid, at: DateTime<Utc>) -> Result<()> {
        diesel::update(
            agent_turns::table
                .filter(agent_turns::id.eq(id))
                .filter(agent_turns::ended_at.is_null()),
        )
        .set(agent_turns::ended_at.eq(at))
        .execute(self.connection)
        .context("end agent turn")?;
        Ok(())
    }
}
