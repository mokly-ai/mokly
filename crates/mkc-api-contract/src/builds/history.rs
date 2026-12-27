//! Public rows of a reference's history.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{BuildId, PublicationId};
use serde::Serialize;
use utoipa::ToSchema;

/// A commit or, for a project without a repository link, one upload.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct HistoryEntry {
    /// The full commit ID.
    #[schema(pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub sha: String,
    /// First line of the commit message, or null without commit metadata.
    #[schema(required)]
    pub title: Option<String>,
    /// The commit author, or null without commit metadata.
    #[schema(required)]
    pub author: Option<String>,
    /// Commit time or, without commit metadata, the stored attempt's time.
    #[schema(format = DateTime)]
    pub time: DateTime<Utc>,
    /// The ready stored render, or null when there is none.
    #[schema(required, value_type = Option<Uuid>)]
    pub publication_id: Option<PublicationId>,
    /// The upload that this row stands for, also a failed one, or null for a commit of a linked project.
    #[schema(required, value_type = Option<Uuid>)]
    pub upload_id: Option<PublicationId>,
    /// The newest failed build when there is no render and the reader may see builds.
    #[schema(required, value_type = Option<Uuid>)]
    pub failed_build_id: Option<BuildId>,
    /// Whether this row is a failed upload of an unlinked project.
    pub upload_failed: bool,
}
