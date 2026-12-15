//! The public health answer: release identity and migration readiness.

use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = Health)]
pub struct HealthView {
    #[schema(inline)]
    pub status: HealthStatus,
    #[schema(min_length = 1)]
    pub version: &'static str,
    /// Git commit embedded at image build, or development locally.
    pub revision: &'static str,
    #[schema(inline)]
    pub migrations: MigrationReadiness,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum HealthStatus {
    Ok,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum MigrationReadiness {
    Current,
}
