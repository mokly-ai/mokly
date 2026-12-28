//! Typed public viewer responses, independent of provider and database rows.

use chrono::{DateTime, Utc};
use mkc_domain::entry_path::EntryPath;
use mkc_domain::ids::{BuildId, ProjectId, PublicationId};
use mkc_domain::publication::PublicationState;
use mkc_mokly_contract::index_values::{ColorScheme, Viewport};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::builds::views::BuildSummary;

use super::publication_state::PublicationFailureView;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Branch {
    pub name: String,
    /// Observed head commit, or null without a provider observation.
    #[schema(required, pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub head_sha: Option<String>,
    #[schema(required, value_type = Option<Uuid>)]
    pub latest_publication_id: Option<PublicationId>,
    /// Newest admitted attempt in any lifecycle state, or null without publication
    /// history.
    #[schema(required)]
    pub newest_publication: Option<PublicationSummary>,
    /// Newest build in any state; null for readers without member access.
    #[schema(required)]
    pub newest_build: Option<BuildSummary>,
    #[schema(format = DateTime)]
    pub updated_at: DateTime<Utc>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PullRequest {
    #[schema(minimum = 1)]
    pub number: i64,
    pub title: String,
    /// Provider login; null for observations predating author retention.
    #[schema(required)]
    pub author: Option<String>,
    pub branch: String,
    /// Observed head commit, or null when the observation has no head.
    #[schema(required, pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub head_sha: Option<String>,
    /// True when the stored head or base GitHub repository ID differs from the project's bound repository ID, including a missing head or base repository. Independent of reader role, plan, build availability and pull request state.
    pub fork: bool,
    #[schema(inline)]
    pub state: PullState,
    #[schema(format = "uri")]
    pub url: String,
    #[schema(required, value_type = Option<Uuid>)]
    pub latest_publication_id: Option<PublicationId>,
    /// Newest admitted attempt in any lifecycle state, or null without publication
    /// history.
    #[schema(required)]
    pub newest_publication: Option<PublicationSummary>,
    /// Newest build in any state; null for readers without member access.
    #[schema(required)]
    pub newest_build: Option<BuildSummary>,
}

/// Project-visible newest attempt; all authorized readers receive the same fields.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PublicationSummary {
    #[schema(inline, format = Uuid)]
    pub id: PublicationId,
    /// Cloud build that created this publication; null when no retained build association exists.
    #[schema(required, value_type = Option<Uuid>)]
    pub build_id: Option<BuildId>,
    #[schema(inline)]
    pub state: PublicationState,
    /// Server admission time.
    #[schema(format = DateTime)]
    pub published_at: DateTime<Utc>,
    #[schema(required, pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub head_sha: Option<String>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum PullState {
    Open,
    Closed,
    Merged,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Screen {
    /// Current entry path. Listing omits paths that fail the server's share selection
    /// checks.
    pub path: EntryPath,
    pub title: String,
    pub views: Vec<ScreenView>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ScreenView {
    #[schema(inline)]
    pub viewport: Viewport,
    #[schema(inline)]
    pub color_scheme: ColorScheme,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Changes {
    #[schema(inline)]
    pub state: ChangesState,
    #[schema(required, minimum = 0)]
    pub added: Option<u64>,
    #[schema(required, minimum = 0)]
    pub changed: Option<u64>,
    #[schema(required, minimum = 0)]
    pub removed: Option<u64>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum ChangesState {
    Available,
    NoComparison,
    Unavailable,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Publication {
    #[schema(inline, format = Uuid)]
    pub id: PublicationId,
    #[schema(inline, format = Uuid)]
    pub project_id: ProjectId,
    /// Cloud build that created this publication; null when no retained build association exists.
    #[schema(required, value_type = Option<Uuid>)]
    pub build_id: Option<BuildId>,
    #[schema(required)]
    pub branch: Option<String>,
    #[schema(required, pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub head_sha: Option<String>,
    #[schema(format = DateTime)]
    pub published_at: DateTime<Utc>,
    #[schema(inline)]
    pub state: PublicationState,
    /// Persisted upload failure classification; null unless the attempt failed.
    #[schema(required, inline)]
    pub failure_code: Option<PublicationFailureView>,
    #[schema(required, format = "uri")]
    pub catalogue_url: Option<String>,
    /// Null until approvals ship.
    #[schema(required, format = Uuid)]
    pub review_id: Option<String>,
    pub changes: Changes,
    /// Observed PR matching the admitted PR number and bound repository; null without
    /// either identity or observation.
    #[schema(required)]
    pub pull_request: Option<PublicationPullRequest>,
}

/// Stored originating PR observation, governed by the enclosing project visibility.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PublicationPullRequest {
    #[schema(minimum = 1)]
    pub number: i64,
    pub title: String,
    /// Provider login; null for observations predating author retention.
    #[schema(required)]
    pub author: Option<String>,
    #[schema(format = "uri")]
    pub url: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ShareLink {
    #[schema(format = "uri")]
    pub url: String,
    #[schema(inline)]
    pub access: ShareAccess,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum ShareAccess {
    Public,
    Members,
}
