//! The receipt of a completed publication upload.

use mkc_domain::ids::{BuildId, ProjectId, PublicationId};
use serde::Serialize;
use utoipa::ToSchema;

use crate::openapi::scalars::receipt_state;
use crate::viewer::publication_state::PublicationStateView;

/// The existing receipt: the publication's persisted state and its addresses.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Receipt {
    #[schema(inline, format = Uuid)]
    pub id: PublicationId,
    #[schema(inline, format = Uuid)]
    pub project_id: ProjectId,
    #[schema(required, value_type = Option<Uuid>)]
    pub build_id: Option<BuildId>,
    #[schema(schema_with = receipt_state)]
    pub state: PublicationStateView,
    #[schema(format = "uri")]
    pub catalogue_url: String,
    #[schema(format = "uri")]
    pub viewer_url: String,
}
