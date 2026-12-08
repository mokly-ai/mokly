//! The production source of a member's fresh GitHub token: the gateway.
//!
//! The gateway gives the access token of a kept grant, whose GitHub login ID
//! is the text of the grant's UUID. When that token is expired or expiring,
//! the gateway first refreshes the grant under its rotation right and saves
//! the new tokens, as for the Git requests of a turn. The source keeps no
//! token and logs none.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_github_interface::credentials::Secret;
use runner_sidecar::Gateway;
use uuid::Uuid;

use crate::github_token_source::{GitHubTokenError, GitHubTokenSource};

/// The source that asks the gateway for the access token of a kept grant.
pub(super) struct GatewayTokenSource {
    /// The gateway that owns the rotation of each kept grant.
    pub(super) gateway: Arc<Gateway>,
}

#[async_trait]
impl GitHubTokenSource for GatewayTokenSource {
    async fn github_token(&self, grant: Uuid) -> Result<Secret, GitHubTokenError> {
        match self.gateway.github_token(&grant.to_string()).await {
            Ok(token) => Ok(Secret::new(token.expose().to_owned())),
            Err(unavailable) => Err(GitHubTokenError::internal_with(
                unavailable,
                "the gateway gave no token of a kept grant",
            )),
        }
    }
}
