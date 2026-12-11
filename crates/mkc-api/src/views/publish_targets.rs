//! Publish-target lookup inputs and current project addresses.

use mkc_domain::slug::{ProjectSlug, WorkspaceSlug};
use serde::Serialize;
use utoipa::ToSchema;

#[derive(Clone, Debug)]
pub(crate) struct PublishTargetQuery {
    pub(crate) repository: String,
    pub(crate) config_path: String,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct PublishTarget {
    pub(crate) workspace_slug: WorkspaceSlug,
    pub(crate) project_slug: ProjectSlug,
    #[schema(format = "uri")]
    pub(crate) plan_url: String,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct PublishTargets {
    pub(crate) targets: Vec<PublishTarget>,
}
