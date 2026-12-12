//! Code exchange, atomic refresh rotation and digest-only token resolution.

use chrono::{DateTime, Duration, Utc};
use mkc_store_interface::oauth::{OAuthLogin, OAuthTokenKind, OAuthTokenPair};
use mkc_store_interface::store::Queries;
use subtle::ConstantTimeEq;
use uuid::Uuid;

use crate::error::{Error, ErrorResultExt, Result};
use crate::identity::Identity;
use crate::oauth::{Grant, Tokens};
use crate::oauth_access::{ACCESS_TOKEN_PREFIX, AccessTokenDigest, checked_digest};
use crate::oauth_clients::known_client;
use crate::oauth_credentials::{credential, s256_challenge};
use crate::runtime::hash;
use crate::service::AuthService;

const REFRESH_PREFIX: &str = "mkr_";
const ACCESS_LIFETIME: Duration = Duration::hours(1);
const REFRESH_LIFETIME: Duration = Duration::days(30);

impl AuthService {
    pub(crate) fn exchange_oauth(
        &self,
        client: &str,
        grant: Grant<'_>,
        peer: &str,
    ) -> Result<Tokens> {
        self.admit_oauth("token", peer)?;
        require_client(client)?;
        match grant {
            Grant::Code {
                code,
                redirect_uri,
                code_verifier,
            } => self.exchange_code(client, code, redirect_uri, code_verifier),
            Grant::Refresh(token) => self.rotate_refresh(client, token),
            Grant::Unsupported => Err(Error::UnsupportedOAuthGrant),
        }
    }

    fn exchange_code(
        &self,
        client: &str,
        code: &str,
        redirect: &str,
        verifier: &str,
    ) -> Result<Tokens> {
        if !credential(code) || !valid_verifier(verifier) {
            return Err(Error::InvalidOAuthGrant);
        }
        let digest = hash(code);
        let challenge = s256_challenge(verifier);
        let pair = TokenSecrets::new(self)?;
        let mut output = None;
        self.transact(false, &mut |queries| {
            let record = queries
                .oauth_code(&digest)
                .context("read authorization code")?
                .ok_or(Error::InvalidOAuthGrant)?;
            let login = lock_login(queries, record.login_id, client)?;
            let now = self.runtime.now();
            if !login.active_at(now)
                || record.used_at.is_some()
                || now >= record.expires_at
                || record.redirect_uri != redirect
                || !bool::from(record.challenge.as_bytes().ct_eq(challenge.as_bytes()))
            {
                return Err(Error::InvalidOAuthGrant);
            }
            if !queries
                .consume_oauth_code(&digest, now)
                .context("consume authorization code")?
            {
                return Err(Error::InvalidOAuthGrant);
            }
            output = Some(pair.save(queries, login, now)?);
            Ok(())
        })?;
        output.ok_or(Error::InvalidOAuthGrant)
    }

    fn rotate_refresh(&self, client: &str, token: &str) -> Result<Tokens> {
        let digest = checked_digest(token, REFRESH_PREFIX).ok_or(Error::InvalidOAuthGrant)?;
        let next = TokenSecrets::new(self)?;
        let mut output = None;
        self.transact(false, &mut |queries| {
            output = None;
            let pair = queries
                .oauth_token_pair(OAuthTokenKind::Refresh, &digest)
                .context("read refresh token")?
                .ok_or(Error::InvalidOAuthGrant)?;
            let login = lock_login(queries, pair.login_id, client)?;
            let now = self.runtime.now();
            if pair.refreshed_at.is_some() {
                queries
                    .revoke_oauth_login(login.user_id, login.id, now)
                    .context("revoke login after refresh token reuse")?;
                return Ok(());
            }
            if !login.active_at(now)
                || !queries
                    .consume_oauth_refresh(&digest, now)
                    .context("consume refresh token")?
            {
                return Err(Error::InvalidOAuthGrant);
            }
            output = Some(next.save(queries, login, now)?);
            Ok(())
        })?;
        output.ok_or(Error::InvalidOAuthGrant)
    }

    pub(crate) fn resolve_oauth_access(&self, token: &str) -> Result<Identity> {
        let token = AccessTokenDigest::parse(token).ok_or(Error::Unauthenticated)?;
        let now = self.runtime.now();
        let mut identity = None;
        self.transact(true, &mut |queries| {
            let login = token
                .active_login(queries, true, &|| now)
                .context("resolve access token")?
                .ok_or(Error::Unauthenticated)?;
            let user = queries
                .user(login.user_id)
                .context("read access token user")?
                .ok_or(Error::Unauthenticated)?;
            identity = Some(Identity::for_oauth(login, user, token.clone()));
            Ok(())
        })?;
        identity.ok_or(Error::Unauthenticated)
    }

    pub(crate) fn revoke_oauth_token(&self, client: &str, token: &str, peer: &str) -> Result<()> {
        self.admit_oauth("revoke", peer)?;
        require_client(client)?;
        let token = checked_digest(token, ACCESS_TOKEN_PREFIX)
            .map(|digest| (OAuthTokenKind::Access, digest))
            .or_else(|| {
                checked_digest(token, REFRESH_PREFIX)
                    .map(|digest| (OAuthTokenKind::Refresh, digest))
            });
        let Some((kind, digest)) = token else {
            return Ok(());
        };
        self.transact(false, &mut |queries| {
            let Some(pair) = queries
                .oauth_token_pair(kind, &digest)
                .context("find revoked token")?
            else {
                return Ok(());
            };
            let Some(login) = queries
                .lock_oauth_login(pair.login_id)
                .context("lock revoked login")?
            else {
                return Ok(());
            };
            let now = self.runtime.now();
            if login.revoked_at.is_some()
                || (kind == OAuthTokenKind::Access && !pair.access_active_at(now))
            {
                return Ok(());
            }
            if login.client_id != client {
                return Err(Error::InvalidOAuthGrant);
            }
            queries
                .revoke_oauth_login(login.user_id, login.id, now)
                .context("revoke token login")?;
            Ok(())
        })
    }
}

fn require_client(client: &str) -> Result<()> {
    known_client(client).ok_or(Error::InvalidOAuthClient)?;
    Ok(())
}

fn lock_login(queries: &mut dyn Queries, id: Uuid, client: &str) -> Result<OAuthLogin> {
    queries
        .lock_oauth_login(id)
        .context("lock OAuth login for exchange")?
        .filter(|login| login.client_id == client)
        .ok_or(Error::InvalidOAuthGrant)
}

fn valid_verifier(verifier: &str) -> bool {
    (43..=128).contains(&verifier.len())
        && verifier
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.' | b'_' | b'~'))
}

struct TokenSecrets {
    access: String,
    refresh: String,
}

impl TokenSecrets {
    fn new(service: &AuthService) -> Result<Self> {
        Ok(Self {
            access: format!(
                "{ACCESS_TOKEN_PREFIX}{}",
                service.runtime.secret().context("generate access token")?
            ),
            refresh: format!(
                "{REFRESH_PREFIX}{}",
                service.runtime.secret().context("generate refresh token")?
            ),
        })
    }

    fn save(
        &self,
        queries: &mut dyn Queries,
        login: OAuthLogin,
        now: DateTime<Utc>,
    ) -> Result<Tokens> {
        let user = queries
            .user(login.user_id)
            .context("read OAuth account")?
            .ok_or(Error::InvalidOAuthGrant)?;
        queries
            .insert_oauth_token_pair(&OAuthTokenPair {
                access_hash: hash(&self.access),
                refresh_hash: hash(&self.refresh),
                login_id: login.id,
                access_expires_at: now + ACCESS_LIFETIME,
                refreshed_at: None,
            })
            .context("save OAuth token digests")?;
        queries
            .touch_oauth_login(login.id, now, now + REFRESH_LIFETIME)
            .context("record use of OAuth login")?;
        Ok(Tokens {
            access_token: self.access.clone(),
            refresh_token: self.refresh.clone(),
            expires_in: ACCESS_LIFETIME.num_seconds(),
            scopes: login.scopes,
            account: user.email,
            login_expires_at: login.expires_at,
        })
    }
}
