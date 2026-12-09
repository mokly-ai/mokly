//! Cross-tenant reads of the operator section.
//!
//! The rows hold records and counts only, never publication files, screens or
//! build output. The caller admits the operator before it runs any of them.

use chrono::{DateTime, NaiveDate, Utc};
use mkc_domain::ids::{BuildId, GrantId, OrganizationId, ProjectId, PublicationId, UserId};
use mkc_domain::slug::WorkspaceSlug;
use mkc_domain::values::{Plan, Role, Visibility};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::build_state::BuildState;
use crate::error::Result;
use crate::publication::PublicationState;

/// The complete newest-first ordering key of an operator list.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreationKey {
    /// Stored creation time, newest first.
    pub created_at: DateTime<Utc>,
    /// Unique tie breaker, highest first.
    pub id: Uuid,
}

/// One account of the operator user list.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OperatorUser {
    /// Account identifier.
    pub id: UserId,
    /// Normalized account email.
    pub email: String,
    /// Login of the account's connected GitHub account, if it has one.
    pub github_login: Option<String>,
    /// Number of workspaces the account is an active member of.
    pub workspaces: i64,
    /// Stored creation time.
    pub created_at: DateTime<Utc>,
    /// The UTC day of the account's last recorded session activity, if one is recorded.
    pub last_active_on: Option<NaiveDate>,
}

impl OperatorUser {
    /// The ordering key of this row.
    pub fn key(&self) -> CreationKey {
        CreationKey {
            created_at: self.created_at,
            id: self.id.0,
        }
    }
}

/// The identity of a workspace that an operator row names.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WorkspaceSummary {
    /// Workspace identifier.
    pub id: OrganizationId,
    /// Display name.
    pub name: String,
    /// Current readable address.
    pub slug: WorkspaceSlug,
    /// Current billing plan.
    pub plan: Plan,
}

/// One workspace of the operator workspace list.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OperatorWorkspace {
    /// The workspace's identity.
    pub workspace: WorkspaceSummary,
    /// Number of active members; pending invitations do not count.
    pub members: i64,
    /// Number of projects.
    pub projects: i64,
    /// Stored creation time.
    pub created_at: DateTime<Utc>,
}

impl OperatorWorkspace {
    /// The ordering key of this row.
    pub fn key(&self) -> CreationKey {
        CreationKey {
            created_at: self.created_at,
            id: self.workspace.id.0,
        }
    }
}

/// A workspace that an account is an active member of, with its role there.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UserWorkspace {
    /// The workspace's identity.
    pub workspace: WorkspaceSummary,
    /// The account's workspace role.
    pub role: Role,
}

/// A direct project grant of an account, with the project's workspace.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UserGrant {
    /// Grant identifier.
    pub id: GrantId,
    /// Granted project.
    pub project: ProjectId,
    /// The project's display name.
    pub project_name: String,
    /// The workspace that owns the project.
    pub workspace: WorkspaceSummary,
    /// The granted project role.
    pub role: Role,
}

/// A project of a workspace, with the time of its newest ready publication.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WorkspaceProject {
    /// Project identifier.
    pub id: ProjectId,
    /// Display name.
    pub name: String,
    /// Canonical repository identity.
    pub repository: String,
    /// Who can read the project.
    pub visibility: Visibility,
    /// Admission time of the newest ready publication, if any.
    pub last_published_at: Option<DateTime<Utc>>,
}

/// A build of a workspace: what it built and how it ended, never its output.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WorkspaceBuild {
    /// Build identifier.
    pub id: BuildId,
    /// Owning project.
    pub project: ProjectId,
    /// Head branch.
    pub branch: String,
    /// Pull request number, absent for a branch build.
    pub pull_request: Option<i64>,
    /// Built head commit.
    pub head_sha: String,
    /// Current lifecycle state.
    pub state: BuildState,
    /// Server scheduling time.
    pub created_at: DateTime<Utc>,
}

/// A publication of a workspace: its reference and state, never its files.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WorkspacePublication {
    /// Publication or upload attempt identifier.
    pub id: PublicationId,
    /// Owning project.
    pub project: ProjectId,
    /// Producer branch, absent until the envelope is accepted.
    pub branch: Option<String>,
    /// Producer pull request number, if any.
    pub pull_request: Option<i64>,
    /// Published head commit, absent until the envelope is accepted.
    pub head_sha: Option<String>,
    /// Current lifecycle state.
    pub state: PublicationState,
    /// Server admission time.
    pub created_at: DateTime<Utc>,
}

/// Queries of the operator section; each runs one statement.
#[unimock::unimock(api = OperatorReadsMock)]
pub trait OperatorReads {
    /// Read at most `limit` accounts after the key, newest first. A search keeps the
    /// accounts whose email contains it, ignoring case.
    fn operator_users(
        &mut self,
        search: Option<&str>,
        after: Option<&CreationKey>,
        limit: i64,
    ) -> Result<Vec<OperatorUser>>;
    /// Read at most `limit` workspaces after the key, newest first. A search keeps the
    /// workspaces whose slug or name contains it, ignoring case.
    fn operator_workspaces(
        &mut self,
        search: Option<&str>,
        after: Option<&CreationKey>,
        limit: i64,
    ) -> Result<Vec<OperatorWorkspace>>;
    /// The UTC day of an account's last recorded session activity, if one is recorded.
    fn operator_last_active_on(&mut self, user: UserId) -> Result<Option<NaiveDate>>;
    /// The workspaces that an account is an active member of, oldest workspace first.
    fn operator_user_workspaces(&mut self, user: UserId) -> Result<Vec<UserWorkspace>>;
    /// The direct project grants of an account, oldest grant first.
    fn operator_user_grants(&mut self, user: UserId) -> Result<Vec<UserGrant>>;
    /// The projects of a workspace, oldest first.
    fn operator_projects(&mut self, workspace: OrganizationId) -> Result<Vec<WorkspaceProject>>;
    /// The newest `limit` builds across the projects of a workspace, newest first.
    fn operator_builds(
        &mut self,
        workspace: OrganizationId,
        limit: i64,
    ) -> Result<Vec<WorkspaceBuild>>;
    /// The newest `limit` publications in any state across the projects of a workspace,
    /// newest first.
    fn operator_publications(
        &mut self,
        workspace: OrganizationId,
        limit: i64,
    ) -> Result<Vec<WorkspacePublication>>;
}
