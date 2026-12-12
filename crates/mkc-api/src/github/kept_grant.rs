//! Keep a member's GitHub grant from the code exchange of a sign-in or a connection.
//!
//! The API keeps a grant only when the key ring that seals stored secrets is
//! set and GitHub gave a refresh token and an expiry, because the gateway can
//! carry only a grant that it can refresh. Otherwise the callback still
//! succeeds, keeps no new grant, and logs a warning with no token detail. The
//! installation flow keeps no grant.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_domain::ids::UserId;
use mkc_github_interface::identity::UserGrant;
use mkc_store_interface::github_state::FlowPurpose;
use mkc_store_interface::github_token::GitHubTokenWrite;
use mkc_store_interface::store::Queries;
use runner_protocol::sensitive::SensitiveString;
use runner_protocol::wire::Timestamp;
use runner_sidecar::logins::Tokens;
use uuid::Uuid;

use crate::error::{ApiErrorResultExt, Result};
use crate::github_grant::{self, GrantBinding};
use crate::secret_sealing::KeyRing;

use super::service::GitHubService;

/// A grant that the callback keeps in its identity transaction.
pub(super) struct KeptGrant<'a> {
    keys: &'a KeyRing,
    id: Uuid,
    tokens: Tokens,
    exchanged_at: DateTime<Utc>,
}

impl GitHubService {
    /// The grant that a callback of `purpose` keeps from `grant`.
    ///
    /// `exchanged_at` precedes the code exchange, so the kept expiry is never
    /// later than GitHub's.
    pub(super) fn kept_grant(
        &self,
        purpose: FlowPurpose,
        grant: &UserGrant,
        exchanged_at: DateTime<Utc>,
    ) -> Option<KeptGrant<'_>> {
        if purpose == FlowPurpose::Install {
            return None;
        }
        let Some(keys) = self.keys.as_deref() else {
            tracing::warn!("GitHub grant not kept: no key seals stored secrets");
            return None;
        };
        let expires_at = grant
            .expires_in
            .and_then(|lifetime| TimeDelta::from_std(lifetime).ok())
            .and_then(|lifetime| exchanged_at.checked_add_signed(lifetime))
            .and_then(|expiry| Timestamp::from_millis(expiry.timestamp_millis()).ok());
        let (Some(refresh_token), Some(expires_at)) = (&grant.refresh_token, expires_at) else {
            tracing::warn!("GitHub grant not kept: GitHub gave no refresh token or expiry");
            return None;
        };
        Some(KeptGrant {
            keys,
            id: self.runtime.id(),
            tokens: Tokens {
                access_token: SensitiveString::new(grant.access_token.expose()),
                refresh_token: SensitiveString::new(refresh_token.expose()),
                expires_at,
            },
            exchanged_at,
        })
    }
}

impl KeptGrant<'_> {
    /// Seal the grant for `user` and `github_user`, and replace the member's
    /// older grant in the caller's transaction.
    pub(super) fn keep(
        &self,
        queries: &mut dyn Queries,
        user: UserId,
        github_user: i64,
    ) -> Result<()> {
        let binding = GrantBinding {
            id: self.id,
            user,
            github_user,
        };
        let sealed =
            github_grant::seal(self.keys, binding, &self.tokens).context("seal GitHub grant")?;
        queries
            .save_github_token(&GitHubTokenWrite {
                id: self.id,
                user_id: user,
                github_user_id: github_user,
                secret_key_id: sealed.key_id,
                secret: sealed.bytes,
                at: self.exchanged_at,
            })
            .context("keep GitHub grant")?;
        Ok(())
    }
}
