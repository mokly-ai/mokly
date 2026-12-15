//! Account response schemas.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = User)]
pub struct UserView {
    #[schema(inline, format = Uuid)]
    pub id: UserId,
    pub name: String,
    #[schema(format = "email")]
    pub email: String,
    pub github_connected: bool,
    /// True while the API holds a GitHub grant of the user that GitHub has not refused.
    pub github_token_usable: bool,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = Session)]
pub struct SessionView {
    pub user: UserView,
    pub csrf_token: String,
    #[schema(inline)]
    pub workspace_ids: Vec<OrganizationId>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = BearerSession)]
pub struct BearerSessionView {
    pub user: UserView,
    #[schema(inline)]
    pub workspace_ids: Vec<OrganizationId>,
}

#[derive(Serialize, ToSchema)]
#[serde(untagged)]
#[expect(
    dead_code,
    reason = "The union describes the two typed replies in the HTTP contract."
)]
pub(crate) enum SessionRead {
    Browser(SessionView),
    Bearer(BearerSessionView),
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = SessionIssued)]
pub struct SessionIssuedView {
    pub session: SessionView,
    pub return_to: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = MagicLinkResult)]
pub struct MagicLinkView {
    #[schema(format = Uuid)]
    pub request_id: Uuid,
    #[schema(format = DateTime)]
    pub resend_after: DateTime<Utc>,
}
