//! Closed login requests of the account and workspace settings.

use serde::Deserialize;
use utoipa::ToSchema;

/// A new personal credential, with subscription support.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(untagged)]
pub enum SetAgentLogin {
    Shared(SetWorkspaceAgentLogin),
    Subscription(#[schema(inline)] SubscriptionLogin),
}

/// The subscription request uses one setup token.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct SubscriptionLogin {
    #[serde(rename = "kind")]
    #[schema(inline)]
    _kind: SubscriptionKind,
    #[schema(min_length = 1, max_length = 4096, pattern = "^[!-~]+$")]
    pub token: String,
}

#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
enum SubscriptionKind {
    Subscription,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(transparent)]
pub struct SetWorkspaceAgentLogin(#[schema(inline)] pub CredentialInput);

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "kebab-case", deny_unknown_fields)]
pub enum CredentialInput {
    ApiKey {
        #[serde(rename = "apiKey")]
        #[schema(min_length = 1, max_length = 4096, pattern = "^[!-~]+$")]
        api_key: String,
    },
    Endpoint {
        /// Endpoint URL, at most 2048 bytes. See docs/protocol/cloud/agent-logins.md#routes.
        #[schema(max_length = 2048)]
        url: String,
        #[serde(rename = "apiKey")]
        #[schema(min_length = 1, max_length = 4096, pattern = "^[!-~]+$")]
        api_key: String,
    },
}
