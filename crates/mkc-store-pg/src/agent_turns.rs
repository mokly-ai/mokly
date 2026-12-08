//! Postgres queries for durable model-gateway turn tokens.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::agent_turns;
use mkc_store_interface::agent_turns::{AgentTurns, NewAgentTurn};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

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
