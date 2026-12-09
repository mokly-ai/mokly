//! The account schemas of the operator reads.

use chrono::{DateTime, NaiveDate, Utc};
use mkc_domain::ids::{GrantId, OrganizationId, ProjectId, UserId};
use mkc_domain::slug::WorkspaceSlug;
use mkc_domain::values::{Plan, Role};
use serde::Serialize;
use utoipa::ToSchema;

use crate::contract::scalars::project_role;

/// One account of the operator user list.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorUser)]
pub(crate) struct UserRow {
    #[schema(inline, format = Uuid)]
    pub(crate) id: UserId,
    #[schema(format = "email")]
    pub(crate) email: String,
    /// The login of the account's connected GitHub account; null without one.
    #[schema(required)]
    pub(crate) github_login: Option<String>,
    #[schema(format = DateTime)]
    pub(crate) created_at: DateTime<Utc>,
    /// The last UTC day on which the account was active; null when none is recorded.
    #[schema(required)]
    pub(crate) last_active_on: Option<NaiveDate>,
    /// The number of workspaces that the account is an active member of.
    #[schema(minimum = 0)]
    pub(crate) workspace_count: i64,
}

/// One account, as the operator user detail reads it.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorUserDetail)]
pub(crate) struct UserDetail {
    #[schema(inline, format = Uuid)]
    pub(crate) id: UserId,
    #[schema(format = "email")]
    pub(crate) email: String,
    /// The login of the account's connected GitHub account; null without one.
    #[schema(required)]
    pub(crate) github_login: Option<String>,
    #[schema(format = DateTime)]
    pub(crate) created_at: DateTime<Utc>,
    /// The last UTC day on which the account was active; null when none is recorded.
    #[schema(required)]
    pub(crate) last_active_on: Option<NaiveDate>,
    /// The account's sessions that have reached neither their absolute nor their idle
    /// deadline.
    #[schema(minimum = 0)]
    pub(crate) active_sessions: i64,
    /// The workspaces that the account is an active member of, oldest first.
    pub(crate) workspaces: Vec<Membership>,
    /// The account's direct project grants, oldest first.
    pub(crate) grants: Vec<GrantRow>,
}

/// The identity of a workspace that an operator record names.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorWorkspaceRef)]
pub(crate) struct WorkspaceRef {
    #[schema(inline, format = Uuid)]
    pub(crate) id: OrganizationId,
    pub(crate) name: String,
    pub(crate) slug: WorkspaceSlug,
    pub(crate) plan: Plan,
}

/// A workspace that the account is an active member of, with its role there.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorMembership)]
pub(crate) struct Membership {
    pub(crate) workspace: WorkspaceRef,
    #[schema(inline)]
    pub(crate) role: Role,
}

/// A direct project grant of the account, with the workspace that owns the project.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorGrant)]
pub(crate) struct GrantRow {
    #[schema(inline, format = Uuid)]
    pub(crate) id: GrantId,
    #[schema(inline, format = Uuid)]
    pub(crate) project_id: ProjectId,
    pub(crate) project_name: String,
    pub(crate) workspace: WorkspaceRef,
    #[schema(schema_with = project_role)]
    pub(crate) role: Role,
}
