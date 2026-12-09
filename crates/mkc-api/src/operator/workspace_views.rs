//! The workspace schemas of the operator reads.
//!
//! A workspace detail names its projects, builds and publications as records only. It
//! carries no publication file, screen, catalogue data, build log or share address.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{BuildId, InstallationId, OrganizationId, ProjectId, PublicationId, UserId};
use mkc_domain::slug::WorkspaceSlug;
use mkc_domain::values::{Plan, Role, Visibility};
use serde::Serialize;
use utoipa::ToSchema;

use crate::billing::views::Subscription;
use crate::builds::state::BuildStateView;
use crate::github::views::{AccountKind, InstallationState};
use crate::viewer::publication_state::PublicationStateView;

/// One workspace of the operator workspace list.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorWorkspace)]
pub(crate) struct WorkspaceRow {
    #[schema(inline, format = Uuid)]
    pub(crate) id: OrganizationId,
    pub(crate) name: String,
    pub(crate) slug: WorkspaceSlug,
    pub(crate) plan: Plan,
    /// The number of active members; pending invitations do not count.
    #[schema(minimum = 0)]
    pub(crate) member_count: i64,
    #[schema(minimum = 0)]
    pub(crate) project_count: i64,
    #[schema(format = DateTime)]
    pub(crate) created_at: DateTime<Utc>,
}

/// One workspace, as the operator workspace detail reads it.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorWorkspaceDetail)]
pub(crate) struct WorkspaceDetail {
    #[schema(inline, format = Uuid)]
    pub(crate) id: OrganizationId,
    pub(crate) name: String,
    pub(crate) slug: WorkspaceSlug,
    pub(crate) plan: Plan,
    #[schema(format = DateTime)]
    pub(crate) created_at: DateTime<Utc>,
    /// The workspace's customer ID in Stripe; null before the workspace has one.
    #[schema(required)]
    pub(crate) stripe_customer_id: Option<String>,
    /// The latest Stripe subscription facts; null without a subscription.
    #[schema(required)]
    pub(crate) subscription: Option<Subscription>,
    /// Distinct active users whose strongest role takes an Editor seat.
    #[schema(minimum = 0)]
    pub(crate) editor_seats: i64,
    /// Distinct active users whose strongest role takes a Collaborator seat.
    #[schema(minimum = 0)]
    pub(crate) collaborator_seats: i64,
    /// The active members, oldest membership first; pending invitations are not members.
    pub(crate) members: Vec<MemberRow>,
    /// The GitHub accounts connected to the workspace.
    pub(crate) github_accounts: Vec<GitHubAccountRow>,
    /// The projects, oldest first. A project opens nothing.
    pub(crate) projects: Vec<ProjectRow>,
    /// The 10 newest builds across the projects, newest first.
    #[schema(max_items = 10)]
    pub(crate) builds: Vec<BuildRow>,
    /// The 10 newest publications in any state across the projects, newest first.
    #[schema(max_items = 10)]
    pub(crate) publications: Vec<PublicationRow>,
}

/// An active member of the workspace.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorMember)]
pub(crate) struct MemberRow {
    #[schema(inline, format = Uuid)]
    pub(crate) user_id: UserId,
    #[schema(format = "email")]
    pub(crate) email: String,
    #[schema(inline)]
    pub(crate) role: Role,
}

/// A GitHub account connected to the workspace.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorGitHubAccount)]
pub(crate) struct GitHubAccountRow {
    #[schema(inline, format = Uuid)]
    pub(crate) id: InstallationId,
    pub(crate) account: String,
    #[schema(inline)]
    pub(crate) account_kind: AccountKind,
    #[schema(inline)]
    pub(crate) state: InstallationState,
}

/// A project of the workspace.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorProject)]
pub(crate) struct ProjectRow {
    #[schema(inline, format = Uuid)]
    pub(crate) id: ProjectId,
    pub(crate) name: String,
    pub(crate) repository: String,
    #[schema(inline)]
    pub(crate) visibility: Visibility,
    /// Admission time of the project's newest ready publication; null without one.
    #[schema(required, format = DateTime)]
    pub(crate) last_published_at: Option<DateTime<Utc>>,
}

/// A build of the workspace: what it built and how it ended.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorBuild)]
pub(crate) struct BuildRow {
    #[schema(inline, format = Uuid)]
    pub(crate) id: BuildId,
    #[schema(inline, format = Uuid)]
    pub(crate) project_id: ProjectId,
    pub(crate) branch: String,
    /// The pull request number; null for a branch build.
    #[schema(required, minimum = 1)]
    pub(crate) pull_request: Option<i64>,
    #[schema(pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub(crate) head_sha: String,
    pub(crate) state: BuildStateView,
    /// Server scheduling time.
    #[schema(format = DateTime)]
    pub(crate) created_at: DateTime<Utc>,
}

/// A publication or upload attempt of the workspace: its reference and its state.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = OperatorPublication)]
pub(crate) struct PublicationRow {
    #[schema(inline, format = Uuid)]
    pub(crate) id: PublicationId,
    #[schema(inline, format = Uuid)]
    pub(crate) project_id: ProjectId,
    /// The producer's branch; null until the upload's envelope is accepted.
    #[schema(required)]
    pub(crate) branch: Option<String>,
    /// The producer's pull request number; null without one.
    #[schema(required, minimum = 1)]
    pub(crate) pull_request: Option<i64>,
    /// The published commit; null until the upload's envelope is accepted.
    #[schema(required, pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub(crate) head_sha: Option<String>,
    #[schema(inline)]
    pub(crate) state: PublicationStateView,
    /// Server admission time.
    #[schema(format = DateTime)]
    pub(crate) created_at: DateTime<Utc>,
}
