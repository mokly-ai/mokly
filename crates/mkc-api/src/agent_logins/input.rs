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
            Operation::SetAccountAgentLogin | Operation::SetWorkspaceAgentLogin
                if request.query.is_empty() =>
            {
                Self::Set(agent()?, endpoints::body(&request.body)?)
            }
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

const KEY_BYTES: usize = 4096;
const URL_BYTES: usize = 2048;

/// A new credential. The payload has no debug representation.
#[derive(Deserialize)]
#[serde(transparent)]
pub(crate) struct SetAgentLogin(CredentialInput);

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

/// Credential fields persisted inside the sealed JSON document.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Credential<'a> {
    api_key: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    url: Option<&'a str>,
}

impl SetAgentLogin {
    pub(super) fn credential(
        &self,
        http_loopback: bool,
    ) -> Result<(AgentLoginKind, Credential<'_>)> {
        let (kind, api_key, url) = match &self.0 {
            CredentialInput::ApiKey { api_key } => (AgentLoginKind::ApiKey, api_key.as_str(), None),
            CredentialInput::Endpoint { url, api_key } => {
                if !valid_endpoint(url, http_loopback) {
                    return Err(ApiError::ValidationFailed);
                }
                (
                    AgentLoginKind::Endpoint,
                    api_key.as_str(),
                    Some(url.as_str()),
                )
            }
        };
        if api_key.is_empty()
            || api_key.len() > KEY_BYTES
            || !api_key.bytes().all(|byte| byte.is_ascii_graphic())
        {
            return Err(ApiError::ValidationFailed);
        }
        Ok((kind, Credential { api_key, url }))
    }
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
}

impl PartialSchema for SetAgentLogin {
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

impl ToSchema for SetAgentLogin {
    fn name() -> Cow<'static, str> {
        Cow::Borrowed("SetAgentLogin")
    }

    fn schemas(schemas: &mut Vec<(String, RefOr<Schema>)>) {
        CredentialInput::schemas(schemas);
    }
}
