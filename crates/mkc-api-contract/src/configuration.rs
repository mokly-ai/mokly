//! The public answer for the optional runtime configuration.

use serde::Serialize;
use utoipa::ToSchema;

/// The public configuration of optional API operations.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Default, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = Configuration)]
pub struct ConfigurationView {
    pub github: bool,
    pub google: bool,
    pub billing: bool,
    pub agent_logins: bool,
    pub branch_sandboxes: bool,
    #[schema(required, inline)]
    pub preview_password: Option<PreviewPassword>,
}

/// The public identity of the shared account that accepts a preview password.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct PreviewPassword {
    #[schema(format = Email)]
    pub account: String,
}
