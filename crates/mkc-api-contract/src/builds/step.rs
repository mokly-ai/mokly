//! The public step component includes null before a build starts.

use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[schema(as = BuildStep)]
pub struct BuildStepView(#[schema(inline)] pub Option<Step>);

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum Step {
    Checkout,
    Install,
    Publish,
}
