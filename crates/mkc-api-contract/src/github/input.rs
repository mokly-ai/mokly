//! Strict GitHub route input shapes.

use mkc_domain::ids::OrganizationId;
use serde::Deserialize;
use utoipa::ToSchema;

use crate::input::deserialize_present;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Start {
    #[schema(nullable = false)]
    pub return_to: Option<String>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Install {
    #[schema(inline, format = Uuid)]
    pub workspace_id: OrganizationId,
    /// Candidate provider installation from a GitHub return without a live flow.
    #[schema(nullable = false, minimum = 1, format = Int64)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub installation_id: Option<i64>,
    #[schema(nullable = false)]
    pub return_to: Option<String>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Callback {
    #[schema(min_length = 1, max_length = 1024)]
    pub code: String,
    #[schema(pattern = "^[a-f0-9]{64}$")]
    pub state: String,
    #[schema(pattern = "^[a-f0-9]{64}$")]
    pub code_verifier: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct InstallationCallback {
    #[schema(minimum = 1, format = Int64)]
    pub installation_id: i64,
    #[schema(pattern = "^[a-f0-9]{64}$")]
    pub state: String,
    #[schema(pattern = "^[a-f0-9]{64}$")]
    pub code_verifier: String,
}
