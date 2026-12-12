//! Credential and project access checks for live sockets.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_auth::api_keys::KeyUse;
use mkc_auth::identity::{Actor, CredentialKind};
use mkc_auth::oauth_access::AccessTokenDigest;
use mkc_auth::runtime::{Runtime, hash};
use mkc_auth::scopes::ScopeSet;
use mkc_auth::service::Authenticator;
use mkc_auth::session_policy::expired;
use mkc_domain::ids::{ProjectId, TokenId};
use mkc_live::connection::Subscriber;
use mkc_store_interface::api_key::KeyOwner;
use mkc_store_interface::store::{Queries, Store};

use crate::builds::reads::member_access;
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::operation::Operation;
use crate::request_authorization::authorize_bearer;
use crate::store_work::ApiWork;

/// Credential sent on the upgrade, before authentication.
pub(crate) enum UpgradeCredential {
    Session {
        origin: Option<String>,
        cookie: Option<String>,
    },
    Bearer(String),
}

pub(crate) trait SocketAccess: Send + Sync {
    fn open(&self, project: ProjectId, credential: UpgradeCredential) -> Result<LiveSession>;

    fn recheck(&self, session: &LiveSession) -> Result<()>;
}

pub(crate) struct LiveSession {
    project: ProjectId,
    pub(super) subscriber: Subscriber,
    pub(super) scopes: ScopeSet,
    credential: StoredCredential,
}

/// Keep only the record reference needed for a socket's next check.
enum StoredCredential {
    Session(String),
    ApiKey(TokenId),
    OAuth(AccessTokenDigest),
}

pub(crate) struct DatabaseSocketAccess {
    pub(crate) auth: Arc<dyn Authenticator>,
    pub(crate) store: Arc<dyn Store>,
    pub(crate) runtime: Arc<dyn Runtime>,
}

impl SocketAccess for DatabaseSocketAccess {
    fn open(&self, project: ProjectId, credential: UpgradeCredential) -> Result<LiveSession> {
        match credential {
            UpgradeCredential::Session { origin, cookie } => {
                self.auth.origin(origin.as_deref())?;
                let cookie = cookie.as_deref().ok_or(ApiError::Unauthenticated)?;
                let credential = StoredCredential::Session(hash(cookie));
                let (subscriber, scopes) = self.check(project, &credential, None)?;
                Ok(LiveSession {
                    project,
                    subscriber,
                    scopes,
                    credential,
                })
            }
            UpgradeCredential::Bearer(bearer) => self.open_bearer(project, &bearer),
        }
    }

    fn recheck(&self, session: &LiveSession) -> Result<()> {
        self.check(
            session.project,
            &session.credential,
            Some(session.subscriber),
        )?;
        Ok(())
    }
}

impl DatabaseSocketAccess {
    fn open_bearer(&self, project: ProjectId, bearer: &str) -> Result<LiveSession> {
        let identity = authorize_bearer(
            self.auth.as_ref(),
            Operation::OpenLiveChannel,
            bearer,
            KeyUse::Request,
        )?;
        let actor = identity.actor();
        let (credential, subscriber) = match (identity.credential_kind, identity.key_id) {
            (CredentialKind::OAuth { user, access, .. }, _) => {
                (StoredCredential::OAuth(access), Subscriber::User(user.id))
            }
            (CredentialKind::PersonalApiKey(user, _), Some(id)) => {
                (StoredCredential::ApiKey(id), Subscriber::User(user.id))
            }
            (CredentialKind::ProjectApiKey(_), Some(id)) => {
                (StoredCredential::ApiKey(id), Subscriber::ProjectKey(id))
            }
            _ => return Err(ApiError::Unauthenticated),
        };
        self.read(&mut |queries| member_access(queries, &actor, project))?;
        Ok(LiveSession {
            project,
            subscriber,
            scopes: identity.scopes,
            credential,
        })
    }

    fn check(
        &self,
        project: ProjectId,
        credential: &StoredCredential,
        expected: Option<Subscriber>,
    ) -> Result<(Subscriber, ScopeSet)> {
        let now = self.runtime.now();
        let mut admitted = None;
        self.read(&mut |queries| {
            let (actor, scopes, current) = credential.resolve(queries, now)?;
            if expected.is_some_and(|subscriber| subscriber != current) {
                return Err(ApiError::Unauthenticated);
            }
            Operation::OpenLiveChannel.require_scope(scopes)?;
            member_access(queries, &actor, project)?;
            admitted = Some((current, scopes));
            Ok(())
        })?;
        admitted.ok_or(ApiError::Unauthenticated)
    }

    fn read(&self, operation: &mut dyn FnMut(&mut dyn Queries) -> Result<()>) -> Result<()> {
        let mut work = ApiWork::new(operation);
        self.store.read(&mut work).context("read live access")?;
        work.finish()
    }
}

impl StoredCredential {
    fn resolve(
        &self,
        queries: &mut dyn Queries,
        now: DateTime<Utc>,
    ) -> Result<(Actor, ScopeSet, Subscriber)> {
        match self {
            Self::Session(hash) => {
                let session = queries
                    .session(hash)
                    .context("read live session")?
                    .ok_or(ApiError::Unauthenticated)?;
                if expired(&session, now) {
                    return Err(ApiError::SessionExpired);
                }
                let user = session.user_id;
                Ok((Actor::User(user), ScopeSet::all(), Subscriber::User(user)))
            }
            Self::ApiKey(id) => {
                let key = queries
                    .api_key(*id)
                    .context("read live API key")?
                    .filter(|key| key.active_at(now))
                    .ok_or(ApiError::Unauthenticated)?;
                let (actor, subscriber) = match key.owner {
                    KeyOwner::Personal(user) => (
                        Actor::PersonalKey(user, key.project_ids, key.scopes),
                        Subscriber::User(user),
                    ),
                    KeyOwner::Project(project) => (
                        Actor::ProjectKey(project, key.scopes),
                        Subscriber::ProjectKey(key.id),
                    ),
                };
                Ok((actor, key.scopes, subscriber))
            }
            Self::OAuth(access) => {
                let login = access
                    .active_login(queries, true, &|| now)
                    .context("read live OAuth token")?
                    .ok_or(ApiError::Unauthenticated)?;
                Ok((
                    Actor::OAuth(login.user_id, login.scopes),
                    login.scopes,
                    Subscriber::User(login.user_id),
                ))
            }
        }
    }
}
