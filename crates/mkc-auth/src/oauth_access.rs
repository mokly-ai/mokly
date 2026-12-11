//! Digest-backed access token resolution for HTTP and publication transactions.

use std::fmt;

use chrono::{DateTime, Utc};
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::oauth::{OAuthLogin, OAuthTokenKind};
use mkc_store_interface::store::Queries;

use crate::desktop_grant_policy::credential;
use crate::runtime::hash;

/// Prefix of an OAuth access token.
pub const ACCESS_TOKEN_PREFIX: &str = "mka_";

/// Reference to a single access token without its raw secret.
#[derive(Clone)]
pub struct AccessTokenDigest(String);

impl AccessTokenDigest {
    /// Validate the format of a bearer and retain only its SHA-256 digest.
    pub fn parse(bearer: &str) -> Option<Self> {
        checked_digest(bearer, ACCESS_TOKEN_PREFIX).map(Self)
    }

    /// Read the login and check both deadlines. A write locks the login so that
    /// revocation and the caller's transaction serialize on the same row.
    pub fn active_login(
        &self,
        queries: &mut dyn Queries,
        read_only: bool,
        clock: &dyn Fn() -> DateTime<Utc>,
    ) -> Result<Option<OAuthLogin>> {
        let Some(pair) = queries
            .oauth_token_pair(OAuthTokenKind::Access, &self.0)
            .context("read access token")?
        else {
            return Ok(None);
        };
        let now = clock();
        if now >= pair.access_expires_at {
            return Ok(None);
        }
        let login = if read_only {
            queries.oauth_login(pair.login_id)
        } else {
            queries.lock_oauth_login(pair.login_id)
        }
        .context("read access token login")?;
        let now = if read_only { now } else { clock() };
        Ok(login.filter(|login| now < pair.access_expires_at && login.active_at(now)))
    }
}

impl fmt::Debug for AccessTokenDigest {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("AccessTokenDigest")
            .finish_non_exhaustive()
    }
}

pub(crate) fn checked_digest(token: &str, prefix: &str) -> Option<String> {
    credential(token.strip_prefix(prefix)?).then(|| hash(token))
}
