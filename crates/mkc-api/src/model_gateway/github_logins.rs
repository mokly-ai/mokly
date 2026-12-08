//! The members' kept GitHub grants as the gateway's GitHub logins.
//!
//! A GitHub login ID is the text of a grant's UUID; any other ID names no
//! login. A grant with a refusal mark reads as no login, takes no rotation
//! lease and is named for no renewal. Without the GitHub settings of the API,
//! the store holds no GitHub login, because only the App that issued a grant
//! can refresh it.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_config::github::{GitHubSettings, WEB_ORIGIN};
use mkc_store_pg::store_error::log_and_convert;
use runner_protocol::sensitive::SensitiveString;
use runner_sidecar::logins::{GitHubLogin, LoginId, LoginStoreError};
use url::{ParseError, Url};
use uuid::Uuid;

use crate::github_grant;

use super::blocking;
use super::login_store::PostgresLoginStore;

const READ_GITHUB_LOGIN: &str = "read GitHub login";
const LIST_RENEWABLE: &str = "list renewable GitHub logins";
const MARK_GITHUB_REFUSED: &str = "mark refused GitHub login";

/// The path of GitHub's token endpoint on the web origin.
const TOKEN_PATH: &str = "/login/oauth/access_token";

/// The age of the newest tokens after which an idle grant is renewed.
const RENEWAL_AGE: TimeDelta = TimeDelta::days(30);

/// The GitHub App whose OAuth client refreshes the members' grants.
pub(crate) struct GitHubApp {
    client_id: String,
    client_secret: SensitiveString,
    refresh_url: Option<Url>,
}

impl GitHubApp {
    /// The App of the API's GitHub settings.
    ///
    /// A development web origin other than GitHub's own also names the token
    /// URL; GitHub's own origin leaves the gateway's GitHub default.
    pub(crate) fn new(settings: &GitHubSettings) -> Result<Self, ParseError> {
        let refresh_url = if settings.web_origin == WEB_ORIGIN {
            None
        } else {
            Some(Url::parse(&format!("{}{TOKEN_PATH}", settings.web_origin))?)
        };
        Ok(Self {
            client_id: settings.client_id.clone(),
            client_secret: SensitiveString::new(settings.client_secret.clone()),
            refresh_url,
        })
    }
}

/// The grant ID that a GitHub login ID names, if any.
pub(super) fn grant_id(id: &str) -> Option<Uuid> {
    id.parse().ok()
}

impl PostgresLoginStore {
    /// Read the grant `id` as a GitHub login, from one read of its row.
    pub(super) async fn read_github_login(
        &self,
        id: &str,
    ) -> Result<Option<GitHubLogin>, LoginStoreError> {
        let (Some(app), Some(id)) = (&self.github, grant_id(id)) else {
            return Ok(None);
        };
        let read = blocking::read(self.store.clone(), READ_GITHUB_LOGIN, move |queries| {
            queries.github_token(id)
        })
        .await;
        let Some(stored) = log_and_convert(READ_GITHUB_LOGIN, read, LoginStoreError::Unavailable)?
        else {
            return Ok(None);
        };
        if stored.refused {
            return Ok(None);
        }
        let Some(tokens) = github_grant::open(&self.keys, &stored) else {
            tracing::error!(
                operation = READ_GITHUB_LOGIN,
                "stored GitHub login could not be opened"
            );
            return Err(LoginStoreError::Unavailable);
        };
        Ok(Some(GitHubLogin {
            tokens,
            client_id: app.client_id.clone(),
            client_secret: app.client_secret.clone(),
            refresh_url: app.refresh_url.clone(),
        }))
    }

    /// The unmarked grants whose newest tokens are older than `RENEWAL_AGE`.
    pub(super) async fn renewable_github_logins(&self) -> Result<Vec<LoginId>, LoginStoreError> {
        if self.github.is_none() {
            return Ok(Vec::new());
        }
        let now = self.runtime.now();
        let saved_before = now
            .checked_sub_signed(RENEWAL_AGE)
            .unwrap_or(DateTime::<Utc>::MIN_UTC);
        let listed = blocking::read(self.store.clone(), LIST_RENEWABLE, move |queries| {
            queries.renewable_github_tokens(saved_before)
        })
        .await;
        Ok(
            log_and_convert(LIST_RENEWABLE, listed, LoginStoreError::Unavailable)?
                .into_iter()
                .map(|id| LoginId::GitHub(id.to_string()))
                .collect(),
        )
    }

    /// Mark the grant `id` as refused once; an unknown ID marks nothing.
    pub(super) async fn mark_github_refused(&self, id: &str) -> Result<(), LoginStoreError> {
        let Some(id) = grant_id(id) else {
            return Ok(());
        };
        let at = self.runtime.now();
        let marked =
            blocking::transaction(self.store.clone(), MARK_GITHUB_REFUSED, move |queries| {
                queries.mark_github_token_refused(id, at)
            })
            .await;
        log_and_convert(MARK_GITHUB_REFUSED, marked, LoginStoreError::Unavailable)
    }
}
