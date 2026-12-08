//! The keep write of a new scoped token under a lock of its turn's row.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, Bool, Timestamptz};
use mkc_db::schema::agent_turn_github_tokens::agent_turn_github_tokens;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::scoped_tokens::{ScopedTokenKeep, ScopedTokenWrite};

use crate::queries::PgQueries;

use super::queries::retire;
use super::rows::KeptRow;

/// Whether the locked turn runs at the time of the write.
#[derive(QueryableByName)]
struct TurnState {
    #[diesel(sql_type = Bool)]
    runs: bool,
}

/// Lock the turn's row, then write the new token as kept or retired.
pub(super) fn keep(
    queries: &mut PgQueries<'_>,
    write: &ScopedTokenWrite,
) -> Result<ScopedTokenKeep> {
    let turn = diesel::sql_query(
        "SELECT (revoked_at IS NULL AND ended_at IS NULL AND expires_at > $2) AS runs
         FROM agent_turns WHERE id = $1 FOR UPDATE",
    )
    .bind::<sql_types::Uuid, _>(write.turn_id)
    .bind::<Timestamptz, _>(write.at)
    .get_result::<TurnState>(queries.connection)
    .optional()
    .context("lock agent turn for a scoped token")?;
    let Some(turn) = turn else {
        return Ok(ScopedTokenKeep::NoTurn);
    };
    if !turn.runs {
        insert(queries, write, Some(write.at))?;
        return Ok(ScopedTokenKeep::TurnEnded);
    }
    let kept = agent_turn_github_tokens::table
        .filter(agent_turn_github_tokens::turn_id.eq(write.turn_id))
        .filter(agent_turn_github_tokens::retired_at.is_null())
        .filter(agent_turn_github_tokens::closed_at.is_null())
        .select(KeptRow::as_select())
        .first(queries.connection)
        .optional()
        .context("read kept scoped token")?;
    if let Some(kept) = kept {
        let kept = kept.dto()?;
        if Some(kept.id) != write.replaces {
            insert(queries, write, Some(write.at))?;
            return Ok(ScopedTokenKeep::Preceded(kept));
        }
        retire(queries, kept.id, write.at)?;
    }
    insert(queries, write, None)?;
    Ok(ScopedTokenKeep::Kept)
}

/// Insert the new token's row, retired at `retired_at` when that is set.
fn insert(
    queries: &mut PgQueries<'_>,
    write: &ScopedTokenWrite,
    retired_at: Option<DateTime<Utc>>,
) -> Result<()> {
    diesel::insert_into(agent_turn_github_tokens::table)
        .values((
            agent_turn_github_tokens::id.eq(write.id),
            agent_turn_github_tokens::turn_id.eq(write.turn_id),
            agent_turn_github_tokens::secret_key_id.eq(&write.secret_key_id),
            agent_turn_github_tokens::secret.eq(&write.secret),
            agent_turn_github_tokens::user_token_digest.eq(&write.user_token_digest),
            agent_turn_github_tokens::expires_at.eq(write.expires_at),
            agent_turn_github_tokens::created_at.eq(write.at),
            agent_turn_github_tokens::retired_at.eq(retired_at),
        ))
        .execute(queries.connection)
        .context("insert scoped token")?;
    Ok(())
}
