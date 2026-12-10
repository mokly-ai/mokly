//! Successful exchange response shared with the API contract.

use std::fmt;

use serde::Serialize;
use utoipa::ToSchema;

/// Credential and locations returned once by a successful exchange.
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
#[schema(as = ConnectLinkGrant)]
pub struct LinkGrant {
    /// Bearer token that the machine uses to open the socket.
    #[schema(min_length = 1, max_length = 512, pattern = "^[A-Za-z0-9._~+/-]+=*$")]
    pub link_token: String,
    /// Absolute WebSocket URL on the API origin.
    pub link_url: String,
    /// App origin allowed to frame the machine's screens.
    pub host_origin: String,
    /// Absolute app URL for the sandbox's branch.
    pub viewer_url: String,
}

impl fmt::Debug for LinkGrant {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("LinkGrant").finish_non_exhaustive()
    }
}
