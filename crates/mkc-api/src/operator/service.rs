//! The operator reads over the store, each in one read-only transaction.

use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_auth::session_policy::IDLE_LIFETIME;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::integration::IntegrationSubject;
use mkc_store_interface::store::{Callback, Store};

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::Page;
use crate::viewer::cursor::{self, Key, Scope};

use super::input::ListQuery;
use super::overview;
use super::overview_views::Overview;
use super::projection::{self, UserRecord, WorkspaceRecord};
use super::user_views::{UserDetail, UserRow};
use super::workspace_views::{WorkspaceDetail, WorkspaceRow};

/// The newest builds, and the newest publications, that a workspace detail lists.
const RECENT_ACTIVITY: i64 = 10;

/// A store read that returned without running the overview callback.
#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/operator/service] the overview read returned no record")]
struct MissingOverview;

/// Cross-tenant reads for an operator; the dispatcher admits the operator first.
#[unimock::unimock(api = [
    OperatorOverviewMock,
    OperatorUsersMock,
    OperatorUserMock,
    OperatorWorkspacesMock,
    OperatorWorkspaceMock
])]
pub(crate) trait OperatorApi: Send + Sync {
    /// The totals counted now and the newest stored days of the history.
    fn overview(&self) -> Result<Overview>;
    /// One newest-first page of accounts.
    fn users(&self, query: &ListQuery) -> Result<Page<UserRow>>;
    /// One account; an unknown or deleted account is `not-found`.
    fn user(&self, id: UserId) -> Result<UserDetail>;
    /// One newest-first page of workspaces.
    fn workspaces(&self, query: &ListQuery) -> Result<Page<WorkspaceRow>>;
    /// One workspace; an unknown or deleted workspace is `not-found`.
    fn workspace(&self, id: OrganizationId) -> Result<WorkspaceDetail>;
}

/// The operator reads of the API.
pub(crate) struct OperatorService {
    /// The records of every tenant.
    pub(crate) store: Arc<dyn Store>,
    /// The clock that ends the active-session window and the count windows.
    pub(crate) runtime: Arc<dyn Runtime>,
}

impl OperatorApi for OperatorService {
    fn overview(&self) -> Result<Overview> {
        let now = self.runtime.now();
        let mut record = None;
        self.store
            .read(&mut Callback(&mut |queries| {
                record = Some(overview::read(queries, now)?);
                Ok(())
            }))
            .context("read operator overview")?;
        record
            .map(overview::project)
            .ok_or_else(|| ApiError::internal(MissingOverview))
    }

    fn users(&self, query: &ListQuery) -> Result<Page<UserRow>> {
        let mut rows = Vec::new();
        self.store
            .read(&mut Callback(&mut |queries| {
                rows = queries.operator_users(
                    query.search.as_deref(),
                    query.after.as_ref(),
                    query.limit as i64 + 1,
                )?;
                Ok(())
            }))
            .context("read operator users")?;
        let scope = Scope::OperatorUsers(query.search.clone());
        let page = cursor::page(rows, query.limit, &scope, |row| Key::Operator(row.key()))?;
        Ok(Page {
            items: page.items.into_iter().map(projection::user_row).collect(),
            next_cursor: page.next_cursor,
        })
    }

    fn user(&self, id: UserId) -> Result<UserDetail> {
        let now = self.runtime.now();
        let mut record = None;
        self.store
            .read(&mut Callback(&mut |queries| {
                record = match queries.user(id)? {
                    Some(user) => Some(UserRecord {
                        github: queries.integration(IntegrationSubject::User(id))?,
                        last_active_on: queries.operator_last_active_on(id)?,
                        active_sessions: queries.active_sessions(id, now, now - IDLE_LIFETIME)?,
                        workspaces: queries.operator_user_workspaces(id)?,
                        grants: queries.operator_user_grants(id)?,
                        user,
                    }),
                    None => None,
                };
                Ok(())
            }))
            .context("read operator user")?;
        record
            .map(projection::user_detail)
            .ok_or(ApiError::NotFound)
    }

    fn workspaces(&self, query: &ListQuery) -> Result<Page<WorkspaceRow>> {
        let mut rows = Vec::new();
        self.store
            .read(&mut Callback(&mut |queries| {
                rows = queries.operator_workspaces(
                    query.search.as_deref(),
                    query.after.as_ref(),
                    query.limit as i64 + 1,
                )?;
                Ok(())
            }))
            .context("read operator workspaces")?;
        let scope = Scope::OperatorWorkspaces(query.search.clone());
        let page = cursor::page(rows, query.limit, &scope, |row| Key::Operator(row.key()))?;
        Ok(Page {
            items: page
                .items
                .into_iter()
                .map(projection::workspace_row)
                .collect(),
            next_cursor: page.next_cursor,
        })
    }

    fn workspace(&self, id: OrganizationId) -> Result<WorkspaceDetail> {
        let mut record = None;
        self.store
            .read(&mut Callback(&mut |queries| {
                record = match queries.organization(id)? {
                    Some(workspace) => Some(WorkspaceRecord {
                        customer: queries.billing_customer(id)?,
                        subscription: queries.billing_subscription(id)?,
                        seats: queries.seat_counts(id)?,
                        members: queries.members(id)?,
                        installations: queries.github_installations(id)?,
                        projects: queries.operator_projects(id)?,
                        builds: queries.operator_builds(id, RECENT_ACTIVITY)?,
                        publications: queries.operator_publications(id, RECENT_ACTIVITY)?,
                        workspace,
                    }),
                    None => None,
                };
                Ok(())
            }))
            .context("read operator workspace")?;
        record
            .map(projection::workspace_detail)
            .ok_or(ApiError::NotFound)
    }
}

#[cfg(test)]
#[path = "_tests_/service/mod.rs"]
mod tests;
