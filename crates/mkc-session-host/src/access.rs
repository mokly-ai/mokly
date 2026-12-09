//! Gate session screens on a one-use grant and current project membership.

use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::{Runtime, hash};
use mkc_domain::ids::{ProjectId, UserId};
use mkc_store_interface::connect_replica::REPLICA_STALE_AFTER;
use mkc_store_interface::connect_socket::SessionScreenRoute;
use mkc_store_interface::error;
use mkc_store_interface::store::{Callback, Queries, Store};
use uuid::Uuid;

use crate::access_error::{AccessError, AccessErrorResultExt, Result};
use crate::capability::{SCREEN_CAPABILITY_SECONDS, ScreenCapabilities, ScreenCapability};

/// Access service shared by the HTTP adapter and its tests.
#[unimock::unimock(api = ScreenAccessMock)]
pub trait ScreenAccess: Send + Sync {
    /// Consume a grant, recheck membership, and sign a branch capability.
    fn exchange(&self, branch: Uuid, grant: &str) -> Result<String>;
    /// Authenticate the screen cookie, recheck membership, and find a route.
    fn authorize(&self, branch: Uuid, cookie: Option<&str>) -> Result<SessionScreenRoute>;
}

/// Screen authorization through the platform store and the configured signing key.
pub struct ScreenAccessService {
    /// Queries and transaction boundary.
    pub store: Arc<dyn Store>,
    /// Time source for grant, cookie and replica deadlines.
    pub runtime: Arc<dyn Runtime>,
    /// Signature and verification for screen-exclusive claims.
    pub capabilities: ScreenCapabilities,
}

impl ScreenAccess for ScreenAccessService {
    fn exchange(&self, branch: Uuid, grant: &str) -> Result<String> {
        if grant.len() != 64
            || !grant
                .bytes()
                .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
        {
            return Err(AccessError::Unauthorized);
        }
        let now = self.runtime.now();
        let digest = hash(grant);
        let mut reader = Err(AccessError::Unauthorized);
        self.store
            .transaction(&mut Callback(&mut |queries| {
                reader = exchange_grant(queries, branch, &digest, now)?;
                Ok(())
            }))
            .context("exchange session screen grant")?;
        let user = reader?;
        Ok(self.capabilities.sign(ScreenCapability {
            branch,
            user,
            expires: (now + TimeDelta::seconds(SCREEN_CAPABILITY_SECONDS)).timestamp(),
        }))
    }

    fn authorize(&self, branch: Uuid, cookie: Option<&str>) -> Result<SessionScreenRoute> {
        let now = self.runtime.now();
        let user = cookie
            .and_then(|value| self.capabilities.verify(value))
            .filter(|claim| claim.branch == branch && claim.expires > now.timestamp())
            .map(|claim| claim.user);
        let mut route = Err(AccessError::Unauthorized);
        self.store
            .read(&mut Callback(&mut |queries| {
                route = authorized_route(queries, branch, user, now)?;
                Ok(())
            }))
            .context("authorize session screen request")?;
        route
    }
}

/// Commit consumption even when the grant's reader has lost membership.
fn exchange_grant(
    queries: &mut dyn Queries,
    branch: Uuid,
    digest: &str,
    now: DateTime<Utc>,
) -> error::Result<Result<UserId>> {
    let Some(project) = queries.screen_branch_project(branch)? else {
        return Ok(Err(AccessError::NotFound));
    };
    let Some(user) = queries.consume_screen_grant(digest, branch, now)? else {
        return Ok(Err(AccessError::Unauthorized));
    };
    Ok(if member_has_access(queries, project, user)? {
        Ok(user)
    } else {
        Err(AccessError::Unauthorized)
    })
}

fn authorized_route(
    queries: &mut dyn Queries,
    branch: Uuid,
    user: Option<UserId>,
    now: DateTime<Utc>,
) -> error::Result<Result<SessionScreenRoute>> {
    let Some(project) = queries.screen_branch_project(branch)? else {
        return Ok(Err(AccessError::NotFound));
    };
    let Some(user) = user else {
        return Ok(Err(AccessError::Unauthorized));
    };
    if !member_has_access(queries, project, user)? {
        return Ok(Err(AccessError::Unauthorized));
    }
    Ok(queries
        .find_session_screen_route(branch, now - REPLICA_STALE_AFTER)?
        .ok_or(AccessError::Unavailable))
}

fn member_has_access(
    queries: &mut dyn Queries,
    project: ProjectId,
    user: UserId,
) -> error::Result<bool> {
    let Some(project) = queries.project(project)? else {
        return Ok(false);
    };
    let inherited = queries
        .members(project.organization_id)?
        .iter()
        .any(|member| member.user_id == Some(user));
    Ok(inherited
        || queries
            .grants(project.id)?
            .iter()
            .any(|grant| grant.user_id == user))
}

#[cfg(test)]
#[path = "_tests_/access_tests.rs"]
mod tests;
