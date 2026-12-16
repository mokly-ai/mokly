//! Closed login requests of the account and workspace settings.

use std::borrow::Cow;

use mkc_domain::values::SessionAgent;
use serde::Deserialize;
use utoipa::openapi::schema::AdditionalProperties;
use utoipa::openapi::{RefOr, Schema};
use utoipa::{PartialSchema, ToSchema};

use crate::error::{ApiError, Result};

/// A new personal credential for an agent.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(untagged)]
pub enum SetAgentLogin {
    Shared(SetWorkspaceAgentLogin),
    Subscription(#[schema(inline)] SubscriptionLogin),
}

impl SetAgentLogin {
    /// Check that the credential kind is available for the agent in the path.
    pub fn validate_for_agent(&self, agent: SessionAgent) -> Result<()> {
        if matches!(self, Self::Subscription(_)) && agent != SessionAgent::Claude {
            return Err(ApiError::ValidationFailed);
        }
        Ok(())
    }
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

/// A shared credential kind accepted by both account and workspace routes.
#[derive(Deserialize)]
#[serde(transparent)]
pub struct SetWorkspaceAgentLogin(pub CredentialInput);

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

impl PartialSchema for SetWorkspaceAgentLogin {
    fn schema() -> RefOr<Schema> {
        let mut schema = CredentialInput::schema();
        if let RefOr::T(Schema::OneOf(union)) = &mut schema {
            for variant in &mut union.items {
                if let RefOr::T(Schema::Object(object)) = variant {
                    object.additional_properties =
                        Some(Box::new(AdditionalProperties::FreeForm(false)));
                }
            }
        }
        schema
    }
}

impl ToSchema for SetWorkspaceAgentLogin {
    fn name() -> Cow<'static, str> {
        Cow::Borrowed("SetWorkspaceAgentLogin")
    }

    fn schemas(schemas: &mut Vec<(String, RefOr<Schema>)>) {
        CredentialInput::schemas(schemas);
    }
}

#[cfg(test)]
#[path = "_tests_/input_tests.rs"]
mod input_tests;
