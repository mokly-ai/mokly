//! Token answers, stored logins, and the secrets observed by a command.

use std::fmt;

use serde::{Deserialize, Serialize};

/// The OAuth credentials and metadata for one receiver.
#[derive(Clone, Deserialize, Serialize)]
pub struct Login {
    access_token: String,
    refresh_token: String,
    scope: String,
    account: Option<String>,
    login_expires_at: Option<String>,
}

impl Login {
    /// Access token for an authenticated request. Keep it out of diagnostics.
    pub fn access_token(&self) -> &str {
        &self.access_token
    }

    /// Space-separated scope names granted by the receiver.
    pub fn scope(&self) -> &str {
        &self.scope
    }

    /// Account name if supplied by the receiver.
    pub fn account(&self) -> Option<&str> {
        self.account.as_deref()
    }

    /// End of the login if supplied by the receiver.
    pub fn login_expires_at(&self) -> Option<&str> {
        self.login_expires_at.as_deref()
    }

    pub(crate) fn refresh_token(&self) -> &str {
        &self.refresh_token
    }
}

impl fmt::Debug for Login {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("Login([redacted])")
    }
}

/// Credential values read during a command, for its output redactor.
#[derive(Default)]
pub struct Secrets(Vec<String>);

impl Secrets {
    /// Values to register before displaying command output.
    pub fn values(&self) -> impl Iterator<Item = &str> {
        self.0.iter().map(String::as_str)
    }

    pub(crate) fn read(&mut self, login: &Login) {
        self.remember(&login.access_token);
        self.remember(&login.refresh_token);
    }

    pub(crate) fn remember(&mut self, value: &str) {
        if !value.is_empty() && !self.0.iter().any(|known| known == value) {
            self.0.push(value.to_owned());
        }
    }
}

#[derive(Deserialize)]
pub(crate) struct TokenResponse {
    token_type: String,
    access_token: String,
    refresh_token: String,
    scope: Option<String>,
    account: Option<String>,
    login_expires_at: Option<String>,
}

impl TokenResponse {
    pub(crate) fn into_login(self, default_scope: &str, secrets: &mut Secrets) -> Option<Login> {
        let login = Login {
            access_token: self.access_token,
            refresh_token: self.refresh_token,
            scope: self.scope.unwrap_or_else(|| default_scope.to_owned()),
            account: self.account,
            login_expires_at: self.login_expires_at,
        };
        secrets.read(&login);
        (self.token_type.eq_ignore_ascii_case("bearer")
            && !login.access_token.is_empty()
            && !login.refresh_token.is_empty())
        .then_some(login)
    }
}
