//! The sealed JSON document of each stored login kind.
//!
//! A login write seals one of these documents, and the model gateway opens it
//! by the stored kind. The field order keeps the stored bytes of earlier
//! writes: `{"apiKey"}`, `{"apiKey","url"}` and `{"token"}`.

use serde::{Deserialize, Serialize};

/// The sealed fields of a provider API key.
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(crate) struct ApiKeyCredential {
    /// The provider API key.
    pub(crate) api_key: String,
}

/// The sealed fields of an own endpoint.
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(crate) struct EndpointCredential {
    /// The key that the endpoint accepts.
    pub(crate) api_key: String,
    /// The address of the endpoint.
    pub(crate) url: String,
}

/// The sealed fields of a Claude subscription.
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SubscriptionCredential {
    /// The token that `claude setup-token` prints.
    pub(crate) token: String,
}
