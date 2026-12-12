//! OAuth authorization, browser approval and account login management.

use chrono::{DateTime, Duration, Months, Utc};
use mkc_domain::ids::UserId;
use mkc_store_interface::oauth::{OAuthCode, OAuthLogin};
use uuid::Uuid;

use crate::error::{Error, ErrorResultExt, Result};
use crate::links::admit;
use crate::oauth_clients::known_client;
use crate::oauth_credentials::valid_challenge;
use crate::runtime::hash;
use crate::scopes::{Scope, ScopeSet};
use crate::service::{AuthService, SessionIdentity};
use crate::session_policy::expired;

/// Untrusted fields submitted after approval.
pub struct Authorization<'a> {
    /// Public client requesting the login.
    pub client_id: &'a str,
    /// OAuth response type, which must be `code`.
    pub response_type: &'a str,
    /// The requested callback, when supplied.
    pub redirect_uri: Option<&'a str>,
    /// Space-separated scope names.
    pub scope: &'a str,
    /// Client's correlation value, when supplied.
    pub state: Option<&'a str>,
    /// PKCE challenge from the client.
    pub code_challenge: &'a str,
    /// PKCE method, which must be `S256`.
    pub code_challenge_method: &'a str,
    /// Untrusted label for the account's login list.
    pub device_label: Option<&'a str>,
}

/// A form grant sent by a registered public client.
pub enum Grant<'a> {
    /// Exchange a one-use code using the verifier and bound redirect.
    Code {
        /// One-use authorization code.
        code: &'a str,
        /// Exact callback bound to the code.
        redirect_uri: &'a str,
        /// PKCE verifier text.
        code_verifier: &'a str,
    },
    /// Rotate an existing refresh token.
    Refresh(&'a str),
    /// A syntactically valid request for an unsupported grant type.
    Unsupported,
}

/// Token exchange result. The two secrets only leave the service at issue.
pub struct Tokens {
    /// Bearer access credential.
    pub access_token: String,
    /// Rotating refresh credential.
    pub refresh_token: String,
    /// Lifetime in seconds of the access token.
    pub expires_in: i64,
    /// Approved scopes in protocol order.
    pub scopes: ScopeSet,
    /// Email address of the approving user.
    pub account: String,
    /// Absolute end of the login.
    pub login_expires_at: DateTime<Utc>,
}

impl AuthService {
    pub(crate) fn approve_oauth(
        &self,
        identity: &SessionIdentity,
        authorization: Authorization<'_>,
        peer: &str,
    ) -> Result<String> {
        self.admit_oauth("authorization", peer)?;
        let client = known_client(authorization.client_id).ok_or(Error::InvalidInput)?;
        let redirect_uri = client
            .redirect(authorization.redirect_uri, self.origins.app_origin())
            .ok_or(Error::InvalidInput)?;
        if authorization.response_type != "code"
            || authorization.code_challenge_method != "S256"
            || !valid_challenge(authorization.code_challenge)
            || authorization.state.is_some_and(|state| {
                state.is_empty() || !state.bytes().all(|byte| (0x20..=0x7e).contains(&byte))
            })
        {
            return Err(Error::InvalidInput);
        }
        let scopes = authorization
            .scope
            .split(' ')
            .map(|value| {
                value
                    .parse::<Scope>()
                    .ok()
                    .filter(|scope| client.permits(*scope))
                    .ok_or(Error::InvalidInput)
            })
            .collect::<Result<ScopeSet>>()?;
        let now = self.runtime.now();
        if expired(&identity.session, now) {
            return Err(Error::SessionExpired);
        }
        let code = self.runtime.secret().context("generate OAuth code")?;
        let expires_at = now
            .checked_add_months(Months::new(12))
            .ok_or_else(|| Error::internal_message("OAuth login expiry exceeds clock range"))?;
        let code_end = now + Duration::minutes(5);
        let login = OAuthLogin {
            id: self.runtime.id(),
            user_id: identity.user.id,
            client_id: authorization.client_id.to_owned(),
            scopes,
            device_label: authorization.device_label.map(device_label),
            created_at: now,
            last_used_at: None,
            idle_expires_at: code_end,
            expires_at,
            revoked_at: None,
        };
        let record = OAuthCode {
            code_hash: hash(&code),
            login_id: login.id,
            redirect_uri,
            challenge: authorization.code_challenge.to_owned(),
            expires_at: code_end,
            used_at: None,
        };
        self.transact(false, &mut |queries| {
            queries
                .insert_oauth_login(&login)
                .context("save OAuth login")?;
            queries
                .insert_oauth_code(&record)
                .context("save OAuth code")
        })?;
        Ok(code)
    }

    pub(crate) fn admit_oauth(&self, endpoint: &str, peer: &str) -> Result<()> {
        let now = self.runtime.now();
        let key = hash(&format!("oauth-{endpoint}:{peer}"));
        self.transact(false, &mut |queries| admit(queries, &key, now, 20))
    }

    pub(crate) fn list_oauth_logins(&self, user: UserId) -> Result<Vec<OAuthLogin>> {
        let now = self.runtime.now();
        let mut logins = Vec::new();
        self.transact(true, &mut |queries| {
            logins = queries
                .oauth_logins(user, now)
                .context("list OAuth logins")?;
            Ok(())
        })?;
        Ok(logins)
    }

    pub(crate) fn revoke_user_oauth_login(&self, user: UserId, login: Uuid) -> Result<()> {
        let now = self.runtime.now();
        self.transact(false, &mut |queries| {
            if !queries
                .revoke_oauth_login(user, login, now)
                .context("revoke OAuth login")?
            {
                return Err(Error::OAuthLoginNotFound);
            }
            Ok(())
        })
    }
}

fn device_label(value: &str) -> String {
    let mut label: String = value
        .chars()
        .filter(|character| !character.is_control())
        .collect();
    label.truncate(label.floor_char_boundary(100));
    label
}
