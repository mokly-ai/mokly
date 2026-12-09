//! Pure projections of the operator store rows to the operator views.

use chrono::NaiveDate;
use mkc_store_interface::billing_customer::BillingCustomer;
use mkc_store_interface::billing_subscription::BillingSubscription;
use mkc_store_interface::github_installation::{Installation, InstallationState};
use mkc_store_interface::integration::Integration;
use mkc_store_interface::member::Member;
use mkc_store_interface::operator::{
    OperatorUser, OperatorWorkspace, UserGrant, UserWorkspace, WorkspaceBuild, WorkspaceProject,
    WorkspacePublication, WorkspaceSummary,
};
use mkc_store_interface::organization::{Organization, SeatCounts};
use mkc_store_interface::user::User;

use crate::github::views;

use super::user_views::{GrantRow, Membership, UserDetail, UserRow, WorkspaceRef};
use super::workspace_views::{
    BuildRow, GitHubAccountRow, MemberRow, ProjectRow, PublicationRow, WorkspaceDetail,
    WorkspaceRow,
};

/// The rows of one account, read in one transaction.
pub(super) struct UserRecord {
    pub(super) user: User,
    pub(super) github: Option<Integration>,
    pub(super) last_active_on: Option<NaiveDate>,
    pub(super) active_sessions: i64,
    pub(super) workspaces: Vec<UserWorkspace>,
    pub(super) grants: Vec<UserGrant>,
}

/// The rows of one workspace, read in one transaction.
pub(super) struct WorkspaceRecord {
    pub(super) workspace: Organization,
    pub(super) customer: Option<BillingCustomer>,
    pub(super) subscription: Option<BillingSubscription>,
    pub(super) seats: SeatCounts,
    pub(super) members: Vec<Member>,
    pub(super) installations: Vec<Installation>,
    pub(super) projects: Vec<WorkspaceProject>,
    pub(super) builds: Vec<WorkspaceBuild>,
    pub(super) publications: Vec<WorkspacePublication>,
}

pub(super) fn user_row(row: OperatorUser) -> UserRow {
    UserRow {
        id: row.id,
        email: row.email,
        github_login: row.github_login,
        created_at: row.created_at,
        last_active_on: row.last_active_on,
        workspace_count: row.workspaces,
    }
}

pub(super) fn user_detail(record: UserRecord) -> UserDetail {
    UserDetail {
        id: record.user.id,
        email: record.user.email,
        github_login: record.github.map(|integration| integration.account),
        created_at: record.user.created_at,
        last_active_on: record.last_active_on,
        active_sessions: record.active_sessions,
        workspaces: record
            .workspaces
            .into_iter()
            .map(|membership| Membership {
                workspace: workspace_ref(membership.workspace),
                role: membership.role,
            })
            .collect(),
        grants: record
            .grants
            .into_iter()
            .map(|grant| GrantRow {
                id: grant.id,
                project_id: grant.project,
                project_name: grant.project_name,
                workspace: workspace_ref(grant.workspace),
                role: grant.role,
            })
            .collect(),
    }
}

pub(super) fn workspace_row(row: OperatorWorkspace) -> WorkspaceRow {
    WorkspaceRow {
        id: row.workspace.id,
        name: row.workspace.name,
        slug: row.workspace.slug,
        plan: row.workspace.plan,
        member_count: row.members,
        project_count: row.projects,
        created_at: row.created_at,
    }
}

pub(super) fn workspace_detail(record: WorkspaceRecord) -> WorkspaceDetail {
    WorkspaceDetail {
        id: record.workspace.id,
        name: record.workspace.name,
        slug: record.workspace.slug,
        plan: record.workspace.plan,
        created_at: record.workspace.created_at,
        stripe_customer_id: record
            .customer
            .map(|customer| customer.provider_customer_id),
        subscription: record.subscription.map(Into::into),
        editor_seats: record.seats.editors,
        collaborator_seats: record.seats.collaborators,
        members: record
            .members
            .into_iter()
            .filter_map(|member| {
                member.user_id.map(|user_id| MemberRow {
                    user_id,
                    email: member.email,
                    role: member.role,
                })
            })
            .collect(),
        github_accounts: record
            .installations
            .into_iter()
            .filter_map(github_account)
            .collect(),
        projects: record.projects.into_iter().map(project).collect(),
        builds: record.builds.into_iter().map(build).collect(),
        publications: record.publications.into_iter().map(publication).collect(),
    }
}

fn workspace_ref(workspace: WorkspaceSummary) -> WorkspaceRef {
    WorkspaceRef {
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        plan: workspace.plan,
    }
}

/// A connected binding, active or suspended; a disconnected one is no account of the
/// workspace.
fn github_account(installation: Installation) -> Option<GitHubAccountRow> {
    let state = match installation.state() {
        InstallationState::Connected => views::InstallationState::Connected,
        InstallationState::Suspended => views::InstallationState::Suspended,
        InstallationState::Absent => return None,
    };
    Some(GitHubAccountRow {
        id: installation.id,
        account: installation.account_name,
        account_kind: installation.account_kind.into(),
        state,
    })
}

fn project(project: WorkspaceProject) -> ProjectRow {
    ProjectRow {
        id: project.id,
        name: project.name,
        repository: project.repository,
        visibility: project.visibility,
        last_published_at: project.last_published_at,
    }
}

fn build(build: WorkspaceBuild) -> BuildRow {
    BuildRow {
        id: build.id,
        project_id: build.project,
        branch: build.branch,
        pull_request: build.pull_request,
        head_sha: build.head_sha,
        state: build.state.into(),
        created_at: build.created_at,
    }
}

fn publication(publication: WorkspacePublication) -> PublicationRow {
    PublicationRow {
        id: publication.id,
        project_id: publication.project,
        branch: publication.branch,
        pull_request: publication.pull_request,
        head_sha: publication.head_sha,
        state: publication.state.into(),
        created_at: publication.created_at,
    }
}
