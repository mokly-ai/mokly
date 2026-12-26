//! The answer that starts a Google sign-in flow.

use std::fmt;

use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = GoogleConnection)]
pub struct Connection {
    #[schema(format = "uri")]
    pub authorize_url: String,
    #[schema(pattern = "^[a-f0-9]{64}$")]
    pub state: String,
    #[schema(pattern = "^[a-f0-9]{64}$")]
    pub code_verifier: String,
}

impl fmt::Debug for Connection {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("GoogleConnection([redacted])")
    }
}
