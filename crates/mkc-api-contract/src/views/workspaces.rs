//! Workspaces response schemas.

use mkc_domain::ids::{MemberId, OrganizationId};
use mkc_domain::slug::WorkspaceSlug;
use mkc_domain::values::{Plan, Role};
use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = Workspace)]
pub struct WorkspaceView {
    #[schema(inline, format = Uuid)]
    pub id: OrganizationId,
    pub name: String,
    pub slug: WorkspaceSlug,
    #[schema(inline)]
    pub role: Role,
    pub plan: Plan,
    #[schema(inline)]
    pub github_installation_state: InstallationState,
    #[schema(minimum = 1)]
    pub version: i64,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceSlugLookupView {
    #[serde(flatten)]
    pub workspace: WorkspaceView,
    pub canonical_slug: WorkspaceSlug,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = WorkspaceSlugSuggestion)]
pub struct WorkspaceSlugSuggestionView {
    pub slug: WorkspaceSlug,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = Member)]
pub struct MemberView {
    #[schema(inline, format = Uuid)]
    pub id: MemberId,
    pub name: String,
    #[schema(format = "email")]
    pub email: String,
    #[schema(inline)]
    pub role: Role,
    #[schema(inline)]
    pub status: MemberStatus,
    #[schema(minimum = 1)]
    pub version: i64,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum MemberStatus {
    Active,
    Invited,
}

/// Bound installation availability for workspace members; disconnected or missing
/// bindings are absent. This does not authorize provider actions.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum InstallationState {
    Connected,
    Suspended,
    Absent,
}
