//! The `OperatorReads` boundary over the operator statements.

use chrono::NaiveDate;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::error::Result;
use mkc_store_interface::operator::{
    CreationKey, OperatorReads, OperatorUser, OperatorWorkspace, UserGrant, UserWorkspace,
    WorkspaceBuild, WorkspaceProject, WorkspacePublication,
};

use crate::queries::PgQueries;

impl OperatorReads for PgQueries<'_> {
    fn operator_users(
        &mut self,
        search: Option<&str>,
        after: Option<&CreationKey>,
        limit: i64,
    ) -> Result<Vec<OperatorUser>> {
        self.user_page(search, after, limit)
    }

    fn operator_workspaces(
        &mut self,
        search: Option<&str>,
        after: Option<&CreationKey>,
        limit: i64,
    ) -> Result<Vec<OperatorWorkspace>> {
        self.workspace_page(search, after, limit)
    }

    fn operator_last_active_on(&mut self, user: UserId) -> Result<Option<NaiveDate>> {
        self.last_active_on(user)
    }

    fn operator_user_workspaces(&mut self, user: UserId) -> Result<Vec<UserWorkspace>> {
        self.user_workspaces(user)
    }

    fn operator_user_grants(&mut self, user: UserId) -> Result<Vec<UserGrant>> {
        self.user_grants(user)
    }

    fn operator_projects(&mut self, workspace: OrganizationId) -> Result<Vec<WorkspaceProject>> {
        self.workspace_projects(workspace)
    }

    fn operator_builds(
        &mut self,
        workspace: OrganizationId,
        limit: i64,
    ) -> Result<Vec<WorkspaceBuild>> {
        self.workspace_builds(workspace, limit)
    }

    fn operator_publications(
        &mut self,
        workspace: OrganizationId,
        limit: i64,
    ) -> Result<Vec<WorkspacePublication>> {
        self.workspace_publications(workspace, limit)
    }
}
