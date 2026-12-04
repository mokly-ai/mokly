//! Authorize each login operation and bind replacement credentials to their row.

use std::mem;
use std::result;
use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_config::secret_keys::SecretKey;
use mkc_config::settings::Settings;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::{AgentLoginKind, AgentLoginOwner, AgentLoginWrite};
use mkc_store_interface::store::{Queries, Store, TRANSACTION_ATTEMPTS};
use ring::rand::SystemRandom;
use uuid::Uuid;

use crate::api_transaction;
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::pagination::Pagination;
use crate::payload::{Page, Payload, Reply};
use crate::secret_sealing::{KeyRing, SealingNonce};

use super::input::{Action, SetAgentLogin};
use super::views::AgentLoginView;

pub(crate) trait AgentLoginsApi: Send + Sync {
    fn execute(
        &self,
        actor: UserId,
        workspace: Option<OrganizationId>,
        action: Action,
    ) -> Result<Reply>;
}

struct AgentLoginsService {
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    keys: KeyRing,
    http_loopback: bool,
}

/// Compose the login service when at least one sealing key is configured.
pub(crate) fn compose(
    settings: &mut Settings,
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
) -> Result<Option<Arc<dyn AgentLoginsApi>>> {
    let keys = mem::take(&mut settings.secret_keys);
    let keys = KeyRing::new(keys.into_iter().map(SecretKey::into_parts))
        .context("initialize stored secret keys")?;
    let Some(keys) = keys else {
        return Ok(None);
    };
    Ok(Some(Arc::new(AgentLoginsService {
        store,
        runtime,
        keys,
        http_loopback: settings.http_loopback,
    })))
}

impl AgentLoginsApi for AgentLoginsService {
    fn execute(
        &self,
        actor: UserId,
        workspace: Option<OrganizationId>,
        action: Action,
    ) -> Result<Reply> {
        let owner = workspace.map_or(AgentLoginOwner::User(actor), AgentLoginOwner::Organization);
        match action {
            Action::List(page) => self.list(actor, owner, page),
            Action::Set(agent, input) => self.set(actor, owner, agent, &input),
            Action::Remove(agent) => api_transaction::run(
                self.store.as_ref(),
                false,
                "remove agent login",
                |queries| {
                    authorize(queries, actor, owner, true)?;
                    queries.delete_agent_login(owner, agent)?;
                    Ok(Reply::empty())
                },
            ),
        }
    }
}

impl AgentLoginsService {
    fn list(&self, actor: UserId, owner: AgentLoginOwner, page: Pagination) -> Result<Reply> {
        api_transaction::run(self.store.as_ref(), true, "list agent logins", |queries| {
            authorize(queries, actor, owner, false)?;
            let agent = SessionAgent::Claude;
            let login = queries.agent_login(owner, agent)?.into_iter().collect();
            let page = page.page(login, |login| login.id);
            Ok(Reply::ok(Payload::AgentLogins(Page {
                items: page
                    .items
                    .into_iter()
                    .map(|login| AgentLoginView::new(agent, login.kind))
                    .collect(),
                next_cursor: page.next_cursor,
            })))
        })
    }

    fn set(
        &self,
        actor: UserId,
        owner: AgentLoginOwner,
        agent: SessionAgent,
        input: &SetAgentLogin,
    ) -> Result<Reply> {
        let (kind, credential) = input.credential(self.http_loopback)?;
        let plaintext = match serde_json::to_vec(&credential) {
            Ok(bytes) => bytes,
            Err(_) => return Err(ApiError::internal(WriteError::Encode)),
        };
        let reserved_id = self.runtime.id();
        let at = self.runtime.now();
        let random = SystemRandom::new();
        let mut nonces = (0..TRANSACTION_ATTEMPTS)
            .map(|_| SealingNonce::generate(&random))
            .collect::<result::Result<Vec<_>, _>>()
            .context("reserve agent login nonces")?
            .into_iter();
        api_transaction::run(self.store.as_ref(), false, "set agent login", |queries| {
            authorize(queries, actor, owner, true)?;
            let id = queries
                .lock_agent_login_id(owner, agent)?
                .unwrap_or(reserved_id);
            let nonce = nonces
                .next()
                .ok_or_else(|| ApiError::internal(WriteError::MissingNonce))?;
            let sealed = self
                .keys
                .seal(
                    nonce,
                    associated_data(id, owner, agent, kind).as_bytes(),
                    &plaintext,
                )
                .context("seal agent login")?;
            queries.save_agent_login(&AgentLoginWrite {
                id,
                owner,
                agent,
                kind,
                secret_key_id: sealed.key_id,
                secret: sealed.bytes,
                at,
            })?;
            Ok(Reply::ok(Payload::AgentLogin(AgentLoginView::new(
                agent, kind,
            ))))
        })
    }
}

#[derive(Debug, thiserror::Error)]
enum WriteError {
    #[error("[mkc-api/agent_logins] cannot encode credential")]
    Encode,
    #[error("[mkc-api/agent_logins] missing nonce for transaction attempt")]
    MissingNonce,
}

fn authorize(
    queries: &mut dyn Queries,
    actor: UserId,
    owner: AgentLoginOwner,
    write: bool,
) -> Result<()> {
    match owner {
        AgentLoginOwner::User(id) => {
            queries.user(id)?.ok_or(ApiError::Unauthenticated)?;
        }
        AgentLoginOwner::Organization(workspace) => {
            let role = queries
                .user_memberships(actor)?
                .into_iter()
                .find(|member| member.organization_id == workspace)
                .map(|member| member.role)
                .ok_or(ApiError::NotFound)?;
            if write && !role.can_admin() {
                return Err(ApiError::PermissionDenied);
            }
        }
    }
    Ok(())
}

pub(super) fn associated_data(
    id: Uuid,
    owner: AgentLoginOwner,
    agent: SessionAgent,
    kind: AgentLoginKind,
) -> String {
    let (subject_kind, subject_id) = owner.subject();
    let agent = match agent {
        SessionAgent::Claude => "claude",
    };
    let kind = kind.as_str();
    format!("mokly/agent-login/v1/{id}/{subject_kind}/{subject_id}/{agent}/{kind}")
}

#[cfg(test)]
#[path = "_tests_/retry_tests.rs"]
mod retry_tests;
