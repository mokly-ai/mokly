//! The one-use screen grant of an agent branch's session host.

use std::fmt;

use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = ScreenGrant)]
pub struct ScreenGrantView {
    /// One-use secret valid for sixty seconds.
    #[schema(pattern = "^[a-f0-9]{64}$")]
    grant: String,
    /// Grant exchange URL on the branch's session host.
    #[schema(format = "uri")]
    exchange_url: String,
    /// Root URL of the branch's session host.
    #[schema(format = "uri")]
    screens_url: String,
}

impl ScreenGrantView {
    /// The grant with the exchange and screen URLs of the session host at `origin`.
    pub fn new(grant: String, origin: String) -> Self {
        Self {
            grant,
            exchange_url: format!("{origin}/_access"),
            screens_url: format!("{origin}/"),
        }
    }
}

impl fmt::Debug for ScreenGrantView {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ScreenGrantView")
            .finish_non_exhaustive()
    }
}
