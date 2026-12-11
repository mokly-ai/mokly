//! Read-only session and project access checks for live sockets.

use std::sync::Arc;

use mkc_auth::identity::Actor;
use mkc_auth::runtime::{Runtime, hash};
use mkc_auth::scopes::ScopeSet;
use mkc_auth::service::Authenticator;
use mkc_auth::session_policy::expired;
use mkc_domain::ids::{ProjectId, UserId};
use mkc_store_interface::store::{Queries, Store};

use crate::builds::reads::member_access;
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::operation::Operation;
use crate::store_work::ApiWork;

pub(crate) trait SocketAccess: Send + Sync {
    fn open(
        &self,
        project: ProjectId,
        origin: Option<&str>,
        credential: Option<&str>,
    ) -> Result<LiveSession>;

    fn recheck(&self, session: &LiveSession) -> Result<()>;
}

pub(crate) struct LiveSession {
    pub(super) project: ProjectId,
    pub(super) user: UserId,
    hash: String,
}

pub(crate) struct DatabaseSocketAccess {
    pub(crate) auth: Arc<dyn Authenticator>,
    pub(crate) store: Arc<dyn Store>,
    pub(crate) runtime: Arc<dyn Runtime>,
}

impl SocketAccess for DatabaseSocketAccess {
    fn open(
        &self,
        project: ProjectId,
        origin: Option<&str>,
        credential: Option<&str>,
    ) -> Result<LiveSession> {
        self.auth.origin(origin)?;
        let hash = hash(credential.ok_or(ApiError::Unauthenticated)?);
        let user = self.check(project, &hash, None)?;
        Ok(LiveSession {
            project,
            user,
            hash,
        })
    }

    fn recheck(&self, session: &LiveSession) -> Result<()> {
        self.check(session.project, &session.hash, Some(session.user))?;
        Ok(())
    }
}

impl DatabaseSocketAccess {
    fn check(
        &self,
        project: ProjectId,
        hash: &str,
        expected_user: Option<UserId>,
    ) -> Result<UserId> {
        let now = self.runtime.now();
        let mut user = None;
        let mut operation = |queries: &mut dyn Queries| {
            let current = queries
                .session(hash)
                .context("read live session")?
                .filter(|current| expected_user.is_none_or(|user| current.user_id == user))
                .ok_or(ApiError::Unauthenticated)?;
            if expired(&current, now) {
                return Err(ApiError::SessionExpired);
            }
            Operation::OpenLiveChannel.require_scope(ScopeSet::all())?;
            member_access(queries, &Actor::User(current.user_id), project)?;
            user = Some(current.user_id);
            Ok(())
        };
        let mut work = ApiWork::new(&mut operation);
        self.store.read(&mut work).context("read live access")?;
        work.finish()?;
        user.ok_or(ApiError::Unauthenticated)
    }
}
