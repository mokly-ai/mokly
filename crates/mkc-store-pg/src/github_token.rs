//! Postgres queries for the members' kept GitHub grants and their leases.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::github_identity::github_user_tokens;
use mkc_domain::ids::UserId;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::github_token::{
    GitHubTokenRotation, GitHubTokenWrite, GitHubTokens, StoredGitHubToken,
};
use uuid::Uuid;

use crate::github_rows::token::Row;
use crate::queries::PgQueries;

impl GitHubTokens for PgQueries<'_> {
    fn save_github_token(&mut self, write: &GitHubTokenWrite) -> Result<()> {
        diesel::delete(
            github_user_tokens::table.filter(github_user_tokens::user_id.eq(write.user_id.0)),
        )
        .execute(self.connection)
        .context("delete older GitHub grant")?;
        diesel::insert_into(github_user_tokens::table)
            .values((
                github_user_tokens::id.eq(write.id),
                github_user_tokens::user_id.eq(write.user_id.0),
                github_user_tokens::github_user_id.eq(write.github_user_id),
                github_user_tokens::secret_key_id.eq(&write.secret_key_id),
                github_user_tokens::secret.eq(&write.secret),
                github_user_tokens::saved_at.eq(write.at),
                github_user_tokens::created_at.eq(write.at),
            ))
            .execute(self.connection)
            .context("insert GitHub grant")?;
        Ok(())
    }

    fn github_token(&mut self, id: Uuid) -> Result<Option<StoredGitHubToken>> {
        Ok(github_user_tokens::table
            .find(id)
            .select(Row::as_select())
            .first(self.connection)
            .optional()
            .context("read GitHub grant")?
            .map(Row::dto))
    }

    fn lock_github_token(&mut self, id: Uuid) -> Result<Option<StoredGitHubToken>> {
        Ok(github_user_tokens::table
            .find(id)
            .select(Row::as_select())
            .for_update()
            .first(self.connection)
            .optional()
            .context("lock GitHub grant")?
            .map(Row::dto))
    }

    fn usable_github_token(&mut self, user: UserId) -> Result<Option<Uuid>> {
        github_user_tokens::table
            .filter(github_user_tokens::user_id.eq(user.0))
            .filter(github_user_tokens::refused_at.is_null())
            .select(github_user_tokens::id)
            .first::<Uuid>(self.connection)
            .optional()
            .context("read usable GitHub grant")
    }

    fn renewable_github_tokens(&mut self, saved_before: DateTime<Utc>) -> Result<Vec<Uuid>> {
        github_user_tokens::table
            .filter(github_user_tokens::refused_at.is_null())
            .filter(github_user_tokens::saved_at.lt(saved_before))
            .order((
                github_user_tokens::saved_at.asc(),
                github_user_tokens::id.asc(),
            ))
            .select(github_user_tokens::id)
            .load::<Uuid>(self.connection)
            .context("list renewable GitHub grants")
    }

    fn take_github_token_lease(
        &mut self,
        id: Uuid,
        holder: Uuid,
        now: DateTime<Utc>,
        until: DateTime<Utc>,
    ) -> Result<bool> {
        let taken = diesel::update(
            github_user_tokens::table
                .find(id)
                .filter(github_user_tokens::refused_at.is_null())
                .filter(
                    github_user_tokens::lease_holder
                        .is_null()
                        .or(github_user_tokens::lease_until.le(now)),
                ),
        )
        .set((
            github_user_tokens::lease_holder.eq(holder),
            github_user_tokens::lease_until.eq(until),
        ))
        .execute(self.connection)
        .context("take GitHub grant lease")?;
        Ok(taken == 1)
    }

    fn release_github_token_lease(&mut self, id: Uuid, holder: Uuid) -> Result<()> {
        diesel::update(
            github_user_tokens::table
                .find(id)
                .filter(github_user_tokens::lease_holder.eq(holder)),
        )
        .set((
            github_user_tokens::lease_holder.eq(None::<Uuid>),
            github_user_tokens::lease_until.eq(None::<DateTime<Utc>>),
        ))
        .execute(self.connection)
        .context("release GitHub grant lease")?;
        Ok(())
    }

    fn rotate_github_token(&mut self, rotation: &GitHubTokenRotation) -> Result<bool> {
        let written = diesel::update(github_user_tokens::table.find(rotation.id))
            .set((
                github_user_tokens::secret_key_id.eq(&rotation.secret_key_id),
                github_user_tokens::secret.eq(&rotation.secret),
                github_user_tokens::saved_at.eq(rotation.at),
            ))
            .execute(self.connection)
            .context("save rotated GitHub grant")?;
        Ok(written == 1)
    }

    fn mark_github_token_refused(&mut self, id: Uuid, at: DateTime<Utc>) -> Result<()> {
        diesel::update(
            github_user_tokens::table
                .find(id)
                .filter(github_user_tokens::refused_at.is_null()),
        )
        .set(github_user_tokens::refused_at.eq(at))
        .execute(self.connection)
        .context("mark GitHub grant refused")?;
        Ok(())
    }
}
