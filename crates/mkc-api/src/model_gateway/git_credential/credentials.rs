//! One Git credential request of a turn token.
//!
//! The route finds the running turn by the digest of the token, and refuses
//! a turn on Mokly credits whose credits are spent, by the same rule as the
//! gateway's revocation store. It applies the repository access rule to the
//! turn's project, and takes the starter's fresh user token from the
//! gateway's token source. It answers the turn's kept scoped token only while
//! that token comes from the same user token, has more than 1 minute left
//! before GitHub's expiry, and opens with the key ring. Otherwise it makes a
//! new one. No log holds a token.

use std::sync::Arc;

use async_trait::async_trait;
use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::user_tokens::{TokenScope, UserTokens};
use mkc_publications::build_eligibility::repository_access;
use mkc_store_interface::error::ErrorResultExt;
use mkc_store_interface::scoped_tokens::RunningTurn;
use mkc_store_interface::store::Store;
use mkc_store_pg::store_error::log_and_convert;

use crate::github_token_source::GitHubTokenSource;
use crate::model_gateway::blocking;
use crate::model_gateway::token_digest::token_digest;
use crate::model_gateway::turn_credits::credits_allow_turn;
use crate::scoped_tokens::seal::{self, TokenBinding};
use crate::secret_sealing::KeyRing;

use super::mint::Mint;

const READ_TURN: &str = "read the running turn of a Git credential";
const APPLY_RULE: &str = "apply the repository access rule to a Git credential";
const RETIRE_TOKEN: &str = "retire the scoped token of a refused turn";

/// The least time before GitHub's expiry at which a kept token still answers.
const RENEWAL_MARGIN: TimeDelta = TimeDelta::minutes(1);

/// The answer to one Git credential request.
pub(crate) enum Credential {
    /// The turn's scoped token.
    Token(Secret),
    /// The turn runs with no grant, so Git gets no credential.
    NoGrant,
    /// The bearer token names no running turn.
    InvalidTurn,
    /// The turn runs on Mokly credits that are spent.
    Refused,
    /// The route makes no token for the turn.
    Unavailable,
}

/// The Git credential of a turn token.
#[async_trait]
pub(crate) trait GitCredentials: Send + Sync {
    /// The credential that answers one Git request with `turn_token`.
    async fn credential(&self, turn_token: &str) -> Credential;
}

/// The credentials over the turn rows, the gateway's token source and
/// GitHub's scoped-token call.
pub(crate) struct DatabaseGitCredentials {
    /// The store of the turns, their scoped tokens and the projects.
    pub(crate) store: Arc<dyn Store>,
    /// The clock of each request and the IDs of the new token rows.
    pub(crate) runtime: Arc<dyn Runtime>,
    /// The policy that reads the Mokly credits of a turn on Mokly credits.
    pub(crate) entitlements: Arc<dyn Entitlements>,
    /// The key ring that seals and opens the scoped tokens.
    pub(crate) keys: Arc<KeyRing>,
    /// The source of the starter's fresh user token.
    pub(crate) tokens: Arc<dyn GitHubTokenSource>,
    /// GitHub's scoped-token and revoke calls, or `None` without the API's
    /// GitHub settings.
    pub(crate) github: Option<Arc<dyn UserTokens>>,
}

#[async_trait]
impl GitCredentials for DatabaseGitCredentials {
    async fn credential(&self, turn_token: &str) -> Credential {
        let now = self.runtime.now();
        let digest = token_digest(turn_token);
        let entitlements = self.entitlements.clone();
        let read = blocking::read(self.store.clone(), READ_TURN, move |queries| {
            let Some(turn) = queries.running_turn(&digest, now)? else {
                return Ok(None);
            };
            let allowed =
                credits_allow_turn(queries, entitlements.as_ref(), turn.id, &turn.login_id, now)?;
            Ok(Some((turn, allowed)))
        })
        .await;
        let Ok(Some((turn, allowed))) = log_and_convert(READ_TURN, read, ()) else {
            return Credential::InvalidTurn;
        };
        if !allowed {
            return Credential::Refused;
        }
        let Some(grant) = turn.github_grant_id else {
            return Credential::NoGrant;
        };
        let Some(github) = self.github.clone() else {
            return Credential::Unavailable;
        };
        let Some(scope) = self.scope(&turn, now).await else {
            return Credential::Unavailable;
        };
        let Ok(user_token) = self.tokens.github_token(grant).await else {
            tracing::warn!(
                turn_id = %turn.id,
                grant_id = %grant,
                "the gateway gave no user token for a turn's Git credential"
            );
            return Credential::Unavailable;
        };
        let user_token_digest = token_digest(user_token.expose());
        if let Some(token) = self.kept(&turn, &user_token_digest, now) {
            return Credential::Token(token);
        }
        let mint = Mint {
            store: self.store.clone(),
            runtime: self.runtime.clone(),
            keys: self.keys.clone(),
            github,
            user_token,
            user_token_digest,
            scope,
            turn: turn.id,
            replaces: turn.kept.as_ref().map(|kept| kept.id),
        };
        match tokio::task::spawn_blocking(move || mint.run()).await {
            Ok(credential) => credential,
            Err(error) => {
                tracing::error!(?error, "a scoped GitHub token task failed");
                Credential::Unavailable
            }
        }
    }
}

impl DatabaseGitCredentials {
    /// The account and the repository of the turn's project by the repository
    /// access rule. When the rule fails, the turn's kept token is retired.
    async fn scope(&self, turn: &RunningTurn, now: DateTime<Utc>) -> Option<TokenScope> {
        let project = turn.project_id;
        let applied = blocking::read(self.store.clone(), APPLY_RULE, move |queries| {
            let access = repository_access(queries, project).context(APPLY_RULE)?;
            Ok(access.map(|access| TokenScope {
                target_id: access.installation.account_id,
                repository_id: access.repository.github_id,
            }))
        })
        .await;
        match log_and_convert(APPLY_RULE, applied, ()) {
            Ok(Some(scope)) => Some(scope),
            Ok(None) => {
                tracing::warn!(
                    turn_id = %turn.id,
                    project_id = %project.0,
                    "the repository access rule refused a turn's Git credential"
                );
                self.retire_kept(turn, now).await;
                None
            }
            Err(()) => None,
        }
    }

    /// Retire the turn's kept token, so the revoke loop revokes it.
    async fn retire_kept(&self, turn: &RunningTurn, now: DateTime<Utc>) {
        let Some(kept) = turn.kept.as_ref().map(|kept| kept.id) else {
            return;
        };
        let retired = blocking::transaction(self.store.clone(), RETIRE_TOKEN, move |queries| {
            queries.retire_scoped_token(kept, now)
        })
        .await;
        log_and_convert(RETIRE_TOKEN, retired, ()).unwrap_or_default();
    }

    /// The kept token, only while it comes from the user token of
    /// `user_token_digest`, has more than `RENEWAL_MARGIN` left, and opens
    /// with the key ring. A kept token that does not open is logged.
    fn kept(
        &self,
        turn: &RunningTurn,
        user_token_digest: &str,
        now: DateTime<Utc>,
    ) -> Option<Secret> {
        let kept = turn.kept.as_ref()?;
        let renew_from = now
            .checked_add_signed(RENEWAL_MARGIN)
            .unwrap_or(DateTime::<Utc>::MAX_UTC);
        if kept.user_token_digest != user_token_digest
            || kept
                .expires_at
                .is_some_and(|expires_at| expires_at <= renew_from)
        {
            return None;
        }
        let binding = TokenBinding {
            id: kept.id,
            turn: turn.id,
        };
        let opened = seal::open(&self.keys, binding, &kept.secret_key_id, &kept.secret);
        if opened.is_none() {
            tracing::error!(
                token_id = %kept.id,
                turn_id = %turn.id,
                "a turn's kept scoped GitHub token could not be opened"
            );
        }
        opened
    }
}
