//! Closed login requests and validation that keeps submitted values private.

use std::borrow::Cow;

use mkc_domain::ids::OrganizationId;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::AgentLoginKind;
use serde::{Deserialize, Serialize};
use url::{Host, Url};
use utoipa::openapi::schema::AdditionalProperties;
use utoipa::openapi::{RefOr, Schema};
use utoipa::{PartialSchema, ToSchema};

use crate::dispatch::Request;
use crate::endpoints;
use crate::error::{ApiError, Result};
use crate::operation::Operation;
use crate::pagination::Pagination;

use super::credential::{ApiKeyCredential, EndpointCredential, SubscriptionCredential};

pub(crate) enum Action {
    List(Pagination),
    Set(SessionAgent, SetAgentLogin),
    Remove(SessionAgent),
}

impl Action {
    pub(crate) fn parse(request: &Request) -> Result<(Option<OrganizationId>, Self)> {
        let workspace = match request.operation {
            Operation::ListWorkspaceAgentLogins
            | Operation::SetWorkspaceAgentLogin
            | Operation::RemoveWorkspaceAgentLogin => Some(
                request
                    .params
                    .get("workspaceId")
                    .and_then(|value| value.parse().ok())
                    .map(OrganizationId)
                    .ok_or(ApiError::ValidationFailed)?,
            ),
            _ => None,
        };
        let agent = || match request.params.get("agent").map(String::as_str) {
            Some("claude") => Ok(SessionAgent::Claude),
            _ => Err(ApiError::ValidationFailed),
        };
        let action = match request.operation {
            Operation::ListAccountAgentLogins | Operation::ListWorkspaceAgentLogins
                if request.body.is_empty() =>
            {
                Self::List(Pagination::parse(&request.query)?)
            }
            Operation::SetAccountAgentLogin if request.query.is_empty() => {
                Self::Set(agent()?, endpoints::body(&request.body)?)
            }
            Operation::SetWorkspaceAgentLogin if request.query.is_empty() => Self::Set(
                agent()?,
                SetAgentLogin::Shared(endpoints::body(&request.body)?),
            ),
            Operation::RemoveAccountAgentLogin | Operation::RemoveWorkspaceAgentLogin
                if request.body.is_empty() && request.query.is_empty() =>
            {
                Self::Remove(agent()?)
            }
            _ => return Err(ApiError::ValidationFailed),
        };
        Ok((workspace, action))
    }
}

const SECRET_BYTES: usize = 4096;
const URL_BYTES: usize = 2048;

/// A new personal credential, with subscription support.
#[derive(Deserialize, ToSchema)]
#[serde(untagged)]
pub(crate) enum SetAgentLogin {
    Shared(SetWorkspaceAgentLogin),
    Subscription(#[schema(inline)] SubscriptionLogin),
}

/// The subscription request uses one setup token.
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct SubscriptionLogin {
    #[serde(rename = "kind")]
    #[schema(inline)]
    _kind: SubscriptionKind,
    #[schema(min_length = 1, max_length = 4096, pattern = "^[!-~]+$")]
    token: String,
}

#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
enum SubscriptionKind {
    Subscription,
}

/// A shared credential kind accepted by both account and workspace routes.
#[derive(Deserialize)]
#[serde(transparent)]
pub(crate) struct SetWorkspaceAgentLogin(CredentialInput);

#[derive(Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "kebab-case", deny_unknown_fields)]
enum CredentialInput {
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

impl SetAgentLogin {
    /// Validate the submitted values and encode the fields to seal.
    pub(super) fn credential(&self, http_loopback: bool) -> Result<(AgentLoginKind, Vec<u8>)> {
        match self {
            Self::Shared(SetWorkspaceAgentLogin(CredentialInput::ApiKey { api_key })) => {
                validate_secret(api_key)?;
                Ok((
                    AgentLoginKind::ApiKey,
                    encode(&ApiKeyCredential {
                        api_key: api_key.clone(),
                    })?,
                ))
            }
            Self::Shared(SetWorkspaceAgentLogin(CredentialInput::Endpoint { url, api_key })) => {
                if !valid_endpoint(url, http_loopback) {
                    return Err(ApiError::ValidationFailed);
                }
                validate_secret(api_key)?;
                Ok((
                    AgentLoginKind::Endpoint,
                    encode(&EndpointCredential {
                        api_key: api_key.clone(),
                        url: url.clone(),
                    })?,
                ))
            }
            Self::Subscription(SubscriptionLogin { token, .. }) => {
                validate_secret(token)?;
                Ok((
                    AgentLoginKind::Subscription,
                    encode(&SubscriptionCredential {
                        token: token.clone(),
                    })?,
                ))
            }
        }
    }
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/agent_logins/input] cannot encode credential")]
struct CredentialEncoding;

fn encode<T: Serialize>(credential: &T) -> Result<Vec<u8>> {
    match serde_json::to_vec(credential) {
        Ok(bytes) => Ok(bytes),
        Err(_) => Err(ApiError::internal(CredentialEncoding)),
    }
}

fn validate_secret(secret: &str) -> Result<()> {
    if secret.is_empty()
        || secret.len() > SECRET_BYTES
        || !secret.bytes().all(|byte| byte.is_ascii_graphic())
    {
        return Err(ApiError::ValidationFailed);
    }
    Ok(())
}

fn valid_endpoint(value: &str, http_loopback: bool) -> bool {
    if value.len() > URL_BYTES {
        return false;
    }
    let Ok(url) = Url::parse(value) else {
        return false;
    };
    if !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return false;
    }
    match (url.scheme(), url.host()) {
        ("https", Some(Host::Domain(host))) => dns_name(host),
        ("http", Some(Host::Ipv4(ip))) => http_loopback && ip.is_loopback(),
        ("http", Some(Host::Ipv6(ip))) => http_loopback && ip.is_loopback(),
        _ => false,
    }
}

fn dns_name(host: &str) -> bool {
    let host = host.strip_suffix('.').unwrap_or(host);
    host.len() <= 253
        && host.contains('.')
        && host.split('.').all(|label| {
            let bytes = label.as_bytes();
            bytes.len() <= 63
                && bytes.first().is_some_and(u8::is_ascii_alphanumeric)
                && bytes.last().is_some_and(u8::is_ascii_alphanumeric)
                && bytes
                    .iter()
                    .all(|byte| byte.is_ascii_alphanumeric() || *byte == b'-')
        })
        && !special_use(host)
}

/// The special-use names, none of which resolves on the public internet. ICANN reserves
/// `internal` for private use, and the others are on the IANA special-use domain names
/// registry. That registry also lists `example.com`, `example.net` and `example.org`, which
/// stay out, because they resolve publicly.
const SPECIAL_USE_NAMES: [&str; 9] = [
    "localhost",
    "local",
    "test",
    "invalid",
    "onion",
    "alt",
    "internal",
    "home.arpa",
    "example",
];

/// Whether `host`, a DNS name without its final dot, is a special-use name or a name under
/// one. It compares whole labels from the right and ignores ASCII case, so `api.localhost`
/// matches `localhost` and `models.contest` matches no name.
fn special_use(host: &str) -> bool {
    SPECIAL_USE_NAMES.iter().any(|name| {
        let mut labels = host.rsplit('.');
        name.rsplit('.').all(|label| {
            labels
                .next()
                .is_some_and(|host_label| host_label.eq_ignore_ascii_case(label))
        })
    })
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
