//! Read-only session and project access checks for live sockets.

use std::sync::Arc;

use mkc_auth::runtime::{Runtime, hash};
use mkc_auth::service::Authenticator;
use mkc_auth::session_policy::expired;
use mkc_domain::ids::{ProjectId, UserId};
use mkc_store_interface::store::{Queries, Store};
use mkc_store_interface::user::User;

use crate::builds::reads::member_role;
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::store_work::ApiWork;

#[cfg_attr(test, unimock::unimock)]
pub(crate) trait SocketAccess: Send + Sync {
    fn open(
        &self,
        project: ProjectId,
        origin: Option<&str>,
        credential: Option<&str>,
    ) -> Result<(LiveSession, String)>;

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
    ) -> Result<(LiveSession, String)> {
        self.auth.origin(origin)?;
        let hash = hash(credential.ok_or(ApiError::Unauthenticated)?);
        let mut participant = None;
        self.check(project, &hash, None, &mut |queries, id| {
            let user = queries
                .user(id)
                .context("read live participant")?
                .ok_or(ApiError::Unauthenticated)?;
            participant = Some((id, participant_name(user)));
            Ok(())
        })?;
        let (user, name) = participant.ok_or(ApiError::Unauthenticated)?;
        Ok((
            LiveSession {
                project,
                user,
                hash,
            },
            name,
        ))
    }

    fn recheck(&self, session: &LiveSession) -> Result<()> {
        self.check(
            session.project,
            &session.hash,
            Some(session.user),
            &mut |_, _| Ok(()),
        )
    }
}

impl DatabaseSocketAccess {
    fn check(
        &self,
        project: ProjectId,
        hash: &str,
        expected_user: Option<UserId>,
        authorized: &mut dyn FnMut(&mut dyn Queries, UserId) -> Result<()>,
    ) -> Result<()> {
        let now = self.runtime.now();
        let mut operation = |queries: &mut dyn Queries| {
            let current = queries
                .session(hash)
                .context("read live session")?
                .filter(|current| expected_user.is_none_or(|user| current.user_id == user))
                .ok_or(ApiError::Unauthenticated)?;
            if expired(&current, now) {
                return Err(ApiError::SessionExpired);
            }
            member_role(queries, Some(current.user_id), project)?;
            authorized(queries, current.user_id)
        };
        let mut work = ApiWork::new(&mut operation);
        self.store.read(&mut work).context("read live access")?;
        work.finish()
    }
}

fn participant_name(mut user: User) -> String {
    if user.name == user.email {
        user.name.truncate(user.name.find('@').unwrap_or(0));
    }
    user.name
}
