//! The gateway's login store over the sealed logins and grants in Postgres.
//!
//! The store opens a stored login at each read and keeps no copy. A login
//! with a refusal mark still serves the turn that picked it, because a turn
//! keeps its login until it ends. Model logins never rotate, so they take no
//! rotation right and are named for no renewal. The members' GitHub grants are
//! the GitHub logins: they rotate under a lease on their row, and the idle
//! ones are named for renewal. Mokly's own key is a hidden model login that
//! the store holds in memory.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_auth::runtime::Runtime;
use mkc_store_interface::store::Store;
use runner_protocol::sensitive::SensitiveString;
use runner_sidecar::logins::{
    GitHubLogin, LoginId, LoginRefusal, LoginStore, LoginStoreError, ModelLogin, TokenLock,
};

use crate::secret_sealing::KeyRing;

use super::github_logins::GitHubApp;
use super::mokly_keys::{MOKLY_CLAUDE_LOGIN_ID, report_refusal};

/// The login store that opens the sealed logins and grants of Postgres.
pub(super) struct PostgresLoginStore {
    /// The store of the logins, the grants and their leases.
    pub(super) store: Arc<dyn Store>,
    /// The key ring that sealed the logins and the grants.
    pub(super) keys: Arc<KeyRing>,
    /// The time of marks, leases and saves, and the ID of each lease holder.
    pub(super) runtime: Arc<dyn Runtime>,
    /// The App that refreshes the grants, or `None` without GitHub settings.
    pub(super) github: Option<GitHubApp>,
    /// Mokly's Anthropic API key, or `None` while the API serves no Mokly credits.
    pub(super) mokly_key: Option<SensitiveString>,
}

impl PostgresLoginStore {
    /// Open logins and grants with `keys`, the key ring that sealed them.
    ///
    /// The store holds no Mokly key until `with_mokly_key` gives it one.
    pub(super) fn new(
        store: Arc<dyn Store>,
        keys: Arc<KeyRing>,
        runtime: Arc<dyn Runtime>,
        github: Option<GitHubApp>,
    ) -> Self {
        Self {
            store,
            keys,
            runtime,
            github,
            mokly_key: None,
        }
    }

    /// Serve `mokly_key` as the login that turns on Mokly credits name.
    pub(super) fn with_mokly_key(mut self, mokly_key: Option<SensitiveString>) -> Self {
        self.mokly_key = mokly_key;
        self
    }
}

#[async_trait]
impl LoginStore for PostgresLoginStore {
    async fn model_login(&self, id: &str) -> Result<Option<ModelLogin>, LoginStoreError> {
        if id == MOKLY_CLAUDE_LOGIN_ID {
            return Ok(self.mokly_login());
        }
        self.read_model_login(id).await
    }

    async fn github_login(&self, id: &str) -> Result<Option<GitHubLogin>, LoginStoreError> {
        self.read_github_login(id).await
    }

    async fn lock_tokens(&self, id: &LoginId) -> Result<Box<dyn TokenLock>, LoginStoreError> {
        match id {
            LoginId::GitHub(id) => self.lock_github_tokens(id).await,
            LoginId::Model(_) => Err(LoginStoreError::Superseded),
        }
    }

    async fn renewable_logins(&self) -> Result<Vec<LoginId>, LoginStoreError> {
        self.renewable_github_logins().await
    }

    async fn login_refused(
        &self,
        id: &LoginId,
        refusal: LoginRefusal,
    ) -> Result<(), LoginStoreError> {
        match id {
            LoginId::Model(id) if id == MOKLY_CLAUDE_LOGIN_ID => {
                report_refusal(refusal);
                Ok(())
            }
            LoginId::Model(id) => self.mark_model_refused(id, refusal).await,
            LoginId::GitHub(id) => self.mark_github_refused(id).await,
        }
    }
}
