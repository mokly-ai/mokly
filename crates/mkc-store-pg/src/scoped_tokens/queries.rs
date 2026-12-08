//! The Postgres queries of the turns' scoped tokens.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Text, Timestamptz};
use mkc_db::schema::agent_turn_github_tokens::agent_turn_github_tokens;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::scoped_tokens::{
    ClaimedScopedToken, RunningTurn, ScopedTokenClose, ScopedTokenKeep, ScopedTokenWrite,
    ScopedTokens,
};
use uuid::Uuid;

use crate::queries::PgQueries;

use super::keep::keep;
use super::rows::{ClaimRow, RunningTurnRow};

impl ScopedTokens for PgQueries<'_> {
    fn running_turn(
        &mut self,
        token_digest: &str,
        at: DateTime<Utc>,
    ) -> Result<Option<RunningTurn>> {
        diesel::sql_query(include_str!("running_turn.sql"))
            .bind::<Text, _>(token_digest)
            .bind::<Timestamptz, _>(at)
            .get_result::<RunningTurnRow>(self.connection)
            .optional()
            .context("read running agent turn")?
            .map(RunningTurnRow::dto)
            .transpose()
    }

    fn keep_scoped_token(&mut self, write: &ScopedTokenWrite) -> Result<ScopedTokenKeep> {
        keep(self, write)
    }

    fn retire_scoped_token(&mut self, id: Uuid, at: DateTime<Utc>) -> Result<()> {
        retire(self, id, at)
    }

    fn claim_scoped_tokens(
        &mut self,
        now: DateTime<Utc>,
        claim_until: DateTime<Utc>,
        limit: i64,
    ) -> Result<Vec<ClaimedScopedToken>> {
        Ok(diesel::sql_query(include_str!("claim.sql"))
            .bind::<Timestamptz, _>(now)
            .bind::<Timestamptz, _>(claim_until)
            .bind::<BigInt, _>(limit)
            .load::<ClaimRow>(self.connection)
            .context("claim scoped tokens for revoke")?
            .into_iter()
            .map(ClaimRow::dto)
            .collect())
    }

    fn close_scoped_token(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        reason: ScopedTokenClose,
    ) -> Result<()> {
        diesel::update(
            agent_turn_github_tokens::table
                .find(id)
                .filter(agent_turn_github_tokens::closed_at.is_null()),
        )
        .set((
            agent_turn_github_tokens::closed_at.eq(at),
            agent_turn_github_tokens::close_reason.eq(close_reason(reason)),
            agent_turn_github_tokens::secret.eq(None::<Vec<u8>>),
            agent_turn_github_tokens::secret_key_id.eq(None::<String>),
        ))
        .execute(self.connection)
        .context("close scoped token")?;
        Ok(())
    }

    fn delay_scoped_token(&mut self, id: Uuid, attempts: i32, due_at: DateTime<Utc>) -> Result<()> {
        diesel::update(
            agent_turn_github_tokens::table
                .find(id)
                .filter(agent_turn_github_tokens::closed_at.is_null()),
        )
        .set((
            agent_turn_github_tokens::revoke_attempts.eq(attempts),
            agent_turn_github_tokens::revoke_due_at.eq(due_at),
        ))
        .execute(self.connection)
        .context("delay scoped token revoke")?;
        Ok(())
    }
}

/// Retire one open token at `at`; a retired or closed token is unchanged.
pub(super) fn retire(queries: &mut PgQueries<'_>, id: Uuid, at: DateTime<Utc>) -> Result<()> {
    diesel::update(
        agent_turn_github_tokens::table
            .find(id)
            .filter(agent_turn_github_tokens::retired_at.is_null())
            .filter(agent_turn_github_tokens::closed_at.is_null()),
    )
    .set(agent_turn_github_tokens::retired_at.eq(at))
    .execute(queries.connection)
    .context("retire scoped token")?;
    Ok(())
}

/// The stored text of a close reason.
fn close_reason(reason: ScopedTokenClose) -> &'static str {
    match reason {
        ScopedTokenClose::Revoked => "revoked",
        ScopedTokenClose::Gone => "gone",
        ScopedTokenClose::Expired => "expired",
        ScopedTokenClose::Abandoned => "abandoned",
    }
}
