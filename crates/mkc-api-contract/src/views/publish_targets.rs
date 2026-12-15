//! Current project addresses of the publish-target lookup.

use mkc_domain::slug::{ProjectSlug, WorkspaceSlug};
use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PublishTarget {
    pub workspace_slug: WorkspaceSlug,
    pub project_slug: ProjectSlug,
    #[schema(format = "uri")]
    pub plan_url: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct PublishTargets {
    pub targets: Vec<PublishTarget>,
}
