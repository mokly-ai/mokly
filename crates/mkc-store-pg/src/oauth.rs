//! Postgres queries for OAuth approval, exchange, rotation and retention.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Nullable, Timestamptz};
use mkc_db::schema::oauth::{oauth_codes, oauth_logins, oauth_token_pairs};
use mkc_domain::ids::UserId;
use mkc_store_interface::auth_prune::PruneBatch;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::oauth::{
    OAuthCode, OAuthLogin, OAuthLogins, OAuthTokenKind, OAuthTokenPair,
};
use uuid::Uuid;

use crate::auth_prune::configure_batch;
use crate::oauth_rows::{CodeRow, LoginRow, TokenRow};
use crate::queries::PgQueries;

impl OAuthLogins for PgQueries<'_> {
    fn insert_oauth_login(&mut self, login: &OAuthLogin) -> Result<()> {
        diesel::insert_into(oauth_logins::table)
            .values(LoginRow::from(login))
            .execute(self.connection)
            .context("insert OAuth login")?;
        Ok(())
    }

    fn insert_oauth_code(&mut self, code: &OAuthCode) -> Result<()> {
        diesel::insert_into(oauth_codes::table)
            .values(CodeRow::from(code))
            .execute(self.connection)
            .context("insert OAuth code")?;
        Ok(())
    }

    fn oauth_code(&mut self, digest: &str) -> Result<Option<OAuthCode>> {
        Ok(oauth_codes::table
            .find(digest)
            .select(CodeRow::as_select())
            .first(self.connection)
            .optional()
            .context("read OAuth code")?
            .map(OAuthCode::from))
    }

    fn consume_oauth_code(&mut self, digest: &str, now: DateTime<Utc>) -> Result<bool> {
        let changed = diesel::update(
            oauth_codes::table
                .find(digest)
                .filter(oauth_codes::used_at.is_null())
                .filter(oauth_codes::expires_at.gt(now)),
        )
        .set(oauth_codes::used_at.eq(now))
        .execute(self.connection)
        .context("consume OAuth code")?;
        Ok(changed == 1)
    }

    fn oauth_login(&mut self, id: Uuid) -> Result<Option<OAuthLogin>> {
        oauth_logins::table
            .find(id)
            .select(LoginRow::as_select())
            .first(self.connection)
            .optional()
            .context("read OAuth login")?
            .map(LoginRow::dto)
            .transpose()
    }

    fn lock_oauth_login(&mut self, id: Uuid) -> Result<Option<OAuthLogin>> {
        oauth_logins::table
            .find(id)
            .for_update()
            .select(LoginRow::as_select())
            .first(self.connection)
            .optional()
            .context("lock OAuth login")?
            .map(LoginRow::dto)
            .transpose()
    }

    fn oauth_token_pair(
        &mut self,
        kind: OAuthTokenKind,
        digest: &str,
    ) -> Result<Option<OAuthTokenPair>> {
        let pairs = oauth_token_pairs::table.into_boxed();
        let matched = match kind {
            OAuthTokenKind::Access => pairs.filter(oauth_token_pairs::access_hash.eq(digest)),
            OAuthTokenKind::Refresh => pairs.filter(oauth_token_pairs::refresh_hash.eq(digest)),
        };
        Ok(matched
            .select(TokenRow::as_select())
            .first(self.connection)
            .optional()
            .context("read OAuth token by digest")?
            .map(OAuthTokenPair::from))
    }

    fn insert_oauth_token_pair(&mut self, pair: &OAuthTokenPair) -> Result<()> {
        diesel::insert_into(oauth_token_pairs::table)
            .values(TokenRow::from(pair))
            .execute(self.connection)
            .context("insert OAuth token pair")?;
        Ok(())
    }

    fn consume_oauth_refresh(&mut self, digest: &str, now: DateTime<Utc>) -> Result<bool> {
        let changed = diesel::update(
            oauth_token_pairs::table
                .filter(oauth_token_pairs::refresh_hash.eq(digest))
                .filter(oauth_token_pairs::refreshed_at.is_null()),
        )
        .set(oauth_token_pairs::refreshed_at.eq(now))
        .execute(self.connection)
        .context("consume OAuth refresh token")?;
        Ok(changed == 1)
    }

    fn touch_oauth_login(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        idle_expires_at: DateTime<Utc>,
    ) -> Result<()> {
        diesel::update(oauth_logins::table.find(id))
            .set((
                oauth_logins::last_used_at.eq(at),
                oauth_logins::idle_expires_at.eq(idle_expires_at),
            ))
            .execute(self.connection)
            .context("record OAuth login use")?;
        Ok(())
    }

    fn revoke_oauth_login(&mut self, user: UserId, id: Uuid, at: DateTime<Utc>) -> Result<bool> {
        let target = oauth_logins::table
            .find(id)
            .filter(oauth_logins::user_id.eq(user.0));
        let revoked = diesel::dsl::sql::<Nullable<Timestamptz>>("COALESCE(revoked_at, ")
            .bind::<Timestamptz, _>(at)
            .sql(")");
        Ok(diesel::update(target)
            .set(oauth_logins::revoked_at.eq(revoked))
            .execute(self.connection)
            .context("revoke owned OAuth login")?
            != 0)
    }

    fn oauth_logins(&mut self, user: UserId, now: DateTime<Utc>) -> Result<Vec<OAuthLogin>> {
        oauth_logins::table
            .filter(oauth_logins::user_id.eq(user.0))
            .filter(oauth_logins::revoked_at.is_null())
            .filter(oauth_logins::expires_at.gt(now))
            .filter(oauth_logins::idle_expires_at.gt(now))
            .order((
                oauth_logins::last_used_at.desc().nulls_last(),
                oauth_logins::created_at.desc(),
                oauth_logins::id.desc(),
            ))
            .select(LoginRow::as_select())
            .load(self.connection)
            .context("list active OAuth logins")?
            .into_iter()
            .map(LoginRow::dto)
            .collect()
    }

    fn prune_oauth_codes(&mut self, before: DateTime<Utc>, batch: PruneBatch) -> Result<usize> {
        let limit = configure_batch(self.connection, batch)?;
        diesel::sql_query(include_str!("oauth_code_retention.sql"))
            .bind::<Timestamptz, _>(before)
            .bind::<BigInt, _>(limit)
            .execute(self.connection)
            .context("prune OAuth codes")
    }

    fn prune_oauth_logins(&mut self, before: DateTime<Utc>, batch: PruneBatch) -> Result<usize> {
        let limit = configure_batch(self.connection, batch)?;
        diesel::sql_query(include_str!("oauth_login_retention.sql"))
            .bind::<Timestamptz, _>(before)
            .bind::<BigInt, _>(limit)
            .execute(self.connection)
            .context("prune OAuth logins")
    }
}
