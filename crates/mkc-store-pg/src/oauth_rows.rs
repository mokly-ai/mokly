//! Diesel row and scope mappings for OAuth records.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::oauth::{oauth_codes, oauth_logins, oauth_token_pairs};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use mkc_store_interface::oauth::{OAuthCode, OAuthLogin, OAuthTokenPair};
use mkc_store_interface::scopes::{Scope, ScopeSet};
use uuid::Uuid;

#[derive(Queryable, Selectable, Insertable)]
#[diesel(table_name = oauth_logins)]
pub(crate) struct LoginRow {
    id: Uuid,
    user_id: Uuid,
    client_id: String,
    scopes: Vec<Option<String>>,
    device_label: Option<String>,
    created_at: DateTime<Utc>,
    last_used_at: Option<DateTime<Utc>>,
    refresh_expires_at: Option<DateTime<Utc>>,
    expires_at: DateTime<Utc>,
    revoked_at: Option<DateTime<Utc>>,
}

impl LoginRow {
    pub(crate) fn dto(self) -> Result<OAuthLogin> {
        let scopes = self.scopes.into_iter().map(|scope| {
            scope
                .ok_or_else(|| Error::internal_message("null OAuth scope"))?
                .parse::<Scope>()
                .context("decode OAuth scope")
        });
        Ok(OAuthLogin {
            id: self.id,
            user_id: self.user_id.into(),
            client_id: self.client_id,
            scopes: scopes.collect::<Result<ScopeSet>>()?,
            device_label: self.device_label,
            created_at: self.created_at,
            last_used_at: self.last_used_at,
            refresh_expires_at: self.refresh_expires_at,
            expires_at: self.expires_at,
            revoked_at: self.revoked_at,
        })
    }
}

impl From<&OAuthLogin> for LoginRow {
    fn from(login: &OAuthLogin) -> Self {
        Self {
            id: login.id,
            user_id: login.user_id.0,
            client_id: login.client_id.clone(),
            scopes: login
                .scopes
                .iter()
                .map(|scope| Some(scope.as_str().to_owned()))
                .collect(),
            device_label: login.device_label.clone(),
            created_at: login.created_at,
            last_used_at: login.last_used_at,
            refresh_expires_at: login.refresh_expires_at,
            expires_at: login.expires_at,
            revoked_at: login.revoked_at,
        }
    }
}

#[derive(Queryable, Selectable, Insertable)]
#[diesel(table_name = oauth_codes)]
pub(crate) struct CodeRow {
    code_hash: String,
    login_id: Uuid,
    redirect_uri: String,
    challenge: String,
    expires_at: DateTime<Utc>,
    used_at: Option<DateTime<Utc>>,
}

impl From<CodeRow> for OAuthCode {
    fn from(row: CodeRow) -> Self {
        Self {
            code_hash: row.code_hash,
            login_id: row.login_id,
            redirect_uri: row.redirect_uri,
            challenge: row.challenge,
            expires_at: row.expires_at,
            used_at: row.used_at,
        }
    }
}

impl From<&OAuthCode> for CodeRow {
    fn from(code: &OAuthCode) -> Self {
        Self {
            code_hash: code.code_hash.clone(),
            login_id: code.login_id,
            redirect_uri: code.redirect_uri.clone(),
            challenge: code.challenge.clone(),
            expires_at: code.expires_at,
            used_at: code.used_at,
        }
    }
}

#[derive(Queryable, Selectable, Insertable)]
#[diesel(table_name = oauth_token_pairs)]
pub(crate) struct TokenRow {
    access_hash: String,
    refresh_hash: String,
    login_id: Uuid,
    access_expires_at: DateTime<Utc>,
    refreshed_at: Option<DateTime<Utc>>,
}

impl From<TokenRow> for OAuthTokenPair {
    fn from(row: TokenRow) -> Self {
        Self {
            access_hash: row.access_hash,
            refresh_hash: row.refresh_hash,
            login_id: row.login_id,
            access_expires_at: row.access_expires_at,
            refreshed_at: row.refreshed_at,
        }
    }
}

impl From<&OAuthTokenPair> for TokenRow {
    fn from(pair: &OAuthTokenPair) -> Self {
        Self {
            access_hash: pair.access_hash.clone(),
            refresh_hash: pair.refresh_hash.clone(),
            login_id: pair.login_id,
            access_expires_at: pair.access_expires_at,
            refreshed_at: pair.refreshed_at,
        }
    }
}
