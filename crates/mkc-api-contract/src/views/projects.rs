//! Projects response schemas.

use mkc_domain::ids::{OrganizationId, ProjectId};
use mkc_domain::slug::{ProjectSlug, WorkspaceSlug};
use mkc_domain::values::Visibility;
use serde::Serialize;
use utoipa::ToSchema;

use crate::error_data::AgentMinutesSpent;

/// A project address and display names for its account project list entry.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AccountProject)]
pub struct AccountProjectView {
    /// Project identifier.
    #[schema(value_type = String, format = Uuid)]
    pub id: ProjectId,
    /// Project display name.
    pub name: String,
    /// Current project slug within the workspace.
    pub slug: ProjectSlug,
    /// Current workspace slug for the project address.
    pub workspace_slug: WorkspaceSlug,
    /// Workspace display name when the credential can read the workspace.
    #[schema(required)]
    pub workspace_name: Option<String>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = Project)]
pub struct ProjectView {
    #[schema(inline, format = Uuid)]
    pub id: ProjectId,
    #[schema(inline, format = Uuid)]
    pub workspace_id: OrganizationId,
    pub name: String,
    pub slug: ProjectSlug,
    pub workspace_slug: WorkspaceSlug,
    pub repository: String,
    pub config_path: String,
    #[schema(inline)]
    pub visibility: Visibility,
    pub require_approval: bool,
    pub can_admin: bool,
    /// True when the caller has project member access. A bearer also needs `reviews:write`.
    pub can_comment: bool,
    /// Whether this project's visibility and the owning workspace's current plan
    /// permit publications. Public projects always allow publishing. This project-scoped
    /// capability does not grant access to workspace or billing data.
    pub publishing_allowed: bool,
    pub automatic_builds: bool,
    /// The repository access rule holds: an installation still selects the linked repository,
    /// and that installation is connected, not suspended and bound to this workspace.
    pub repository_connected: bool,
    /// The default branch of the linked repository. Null for a project with no linked repository.
    #[schema(required)]
    pub default_branch: Option<String>,
    /// Builds are configured and the repository is connected.
    pub builds_available: bool,
    /// Builds are available, publishing is allowed, and the caller is an effective project admin or member.
    pub can_request_builds: bool,
    /// The reader's effective project role allows starting agent branches and adding sessions.
    /// This role check is independent of deployment, plan and repository access.
    pub can_start_agents: bool,
    /// Spent session minutes on a project detail read for a reader who can start sessions.
    /// Null when sandbox time is available or the read does not disclose the pool.
    #[schema(required)]
    pub agent_minutes_spent: Option<AgentMinutesSpent>,
    #[schema(minimum = 1)]
    pub version: i64,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSlugLookupView {
    #[serde(flatten)]
    pub project: ProjectView,
    pub canonical_slug: ProjectSlug,
    pub canonical_workspace_slug: WorkspaceSlug,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = ProjectSlugSuggestion)]
pub struct ProjectSlugSuggestionView {
    pub slug: ProjectSlug,
}
