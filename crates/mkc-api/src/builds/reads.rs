//! Build visibility and database pagination precede all build projections.

use mkc_auth::identity::Actor;
use mkc_auth::project_access::can_publish;
use mkc_auth::scopes::Scope;
use mkc_domain::ids::{BuildId, ProjectId};
use mkc_domain::values::Role;
use mkc_store_interface::build_history::HistoryEntry;
use mkc_store_interface::store::Queries;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Page, Payload, Reply};
use crate::platform::project_access::{ProjectAccess, ProjectReader};
use crate::viewer::cursor::{self, Key};
use crate::viewer::input::{Action, Query, Read};
use crate::viewer::projection::publication;

use super::history;
use super::input::LogQuery;
use super::projection;
use super::service::BuildsService;

pub(crate) fn can_write(actor: &Actor, role: Option<Role>) -> bool {
    actor.has_scope(Scope::BuildsWrite) && (actor.owned_project().is_some() || can_publish(role))
}

/// Whether a caller with project access may read its build data.
pub(crate) fn can_read(actor: &Actor, role: Option<Role>) -> bool {
    actor.has_scope(Scope::BuildsRead) && has_member_access(actor, role)
}

fn has_member_access(actor: &Actor, role: Option<Role>) -> bool {
    role.is_some() || actor.owned_project().is_some()
}

/// Require a project role or its project key for the live channel.
pub(crate) fn member_access(
    queries: &mut dyn Queries,
    actor: &Actor,
    project: ProjectId,
) -> Result<()> {
    if !has_member_access(actor, read_project_role(queries, actor, project)?) {
        return Err(ApiError::NotFound);
    }
    Ok(())
}

fn build_read_access(
    queries: &mut dyn Queries,
    actor: &Actor,
    project: ProjectId,
) -> Result<Option<Role>> {
    let role = read_project_role(queries, actor, project)?;
    if !can_read(actor, role) {
        return Err(ApiError::NotFound);
    }
    Ok(role)
}

fn read_project_role(
    queries: &mut dyn Queries,
    actor: &Actor,
    project: ProjectId,
) -> Result<Option<Role>> {
    let access: &dyn ProjectAccess = &ProjectReader { actor };
    let (_, role) = access.read(queries, project)?;
    Ok(role)
}

pub(crate) fn write_access(
    queries: &mut dyn Queries,
    actor: &Actor,
    project: ProjectId,
) -> Result<()> {
    let access: &dyn ProjectAccess = &ProjectReader { actor };
    let (_, role) = access.read(queries, project)?;
    if actor.owned_project().is_some() {
        Ok(())
    } else {
        authorize(role.ok_or(ApiError::PermissionDenied)?)
    }
}

pub(crate) fn authorize(role: Role) -> Result<()> {
    if !can_publish(Some(role)) {
        return Err(ApiError::PermissionDenied);
    }
    Ok(())
}

impl BuildsService {
    pub(super) fn history(&self, actor: &Actor, project: ProjectId, query: &str) -> Result<Reply> {
        let query = Query::parse(
            Action {
                project,
                read: Read::BuildHistory,
            },
            query,
        )?;
        let mut rows = Vec::new();
        let mut role = None;
        self.transact(true, &mut |queries| {
            role = read_project_role(queries, actor, project)?;
            let after = match &query.after {
                Some(Key::History(key)) => Some(key),
                _ => None,
            };
            rows = queries
                .build_history(
                    project,
                    &query.filter,
                    after,
                    query.limit as i64 + 1,
                    can_read(actor, role),
                )
                .context("read combined publication and build history")?;
            Ok(())
        })?;
        let page = cursor::page(rows, query.limit, query.scope()?, |row| {
            Key::History(row.key())
        })?;
        let items = page
            .items
            .into_iter()
            .map(|row| match row {
                HistoryEntry::Publication(row) => {
                    history::HistoryEntry::publication(publication(&row, &self.locations))
                }
                HistoryEntry::Build(row) => {
                    history::HistoryEntry::build(projection::build(row, can_write(actor, role)))
                }
            })
            .collect();
        Ok(Reply::ok(Payload::History(Page {
            items,
            next_cursor: page.next_cursor,
        })))
    }

    pub(super) fn build(&self, actor: &Actor, project: ProjectId, build: BuildId) -> Result<Reply> {
        let mut result = None;
        self.transact(true, &mut |queries| {
            let role = build_read_access(queries, actor, project)?;
            let row = queries
                .viewer_build(project, build)
                .context("read project build")?
                .ok_or(ApiError::NotFound)?;
            result = Some(projection::build(row, can_write(actor, role)));
            Ok(())
        })?;
        Ok(Reply::ok(Payload::Build(result.ok_or(ApiError::NotFound)?)))
    }

    pub(super) fn log(
        &self,
        actor: &Actor,
        project: ProjectId,
        build: BuildId,
        query: &str,
    ) -> Result<Reply> {
        let query = LogQuery::parse(query)?;
        let mut result = None;
        self.transact(true, &mut |queries| {
            build_read_access(queries, actor, project)?;
            let window = queries
                .build_log(project, build, query.after, query.limit)
                .context("read build log window")?
                .ok_or(ApiError::NotFound)?;
            result = Some(projection::log(window));
            Ok(())
        })?;
        Ok(Reply::ok(Payload::BuildLog(
            result.ok_or(ApiError::NotFound)?,
        )))
    }

    pub(super) fn cancel(
        &self,
        actor: &Actor,
        project: ProjectId,
        build: BuildId,
    ) -> Result<Reply> {
        let at = self.runtime.now();
        let mut result = None;
        self.transact(false, &mut |queries| {
            write_access(queries, actor, project)?;
            queries
                .cancel_build(project, build, at)
                .context("cancel project build")?
                .ok_or(ApiError::NotFound)?;
            let row = queries
                .viewer_build(project, build)
                .context("read cancelled build context")?
                .ok_or(ApiError::NotFound)?;
            result = Some(projection::build(row, true));
            Ok(())
        })?;
        Ok(Reply::ok(Payload::Build(result.ok_or(ApiError::NotFound)?)))
    }
}
