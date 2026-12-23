//! Security schemes and metadata that the OpenAPI derive cannot express.

use std::iter::empty;

use serde_json::Value;
use utoipa::Modify;
use utoipa::openapi::info::LicenseBuilder;
use utoipa::openapi::security::{
    ApiKey, ApiKeyValue, HttpAuthScheme, HttpBuilder, SecurityRequirement, SecurityScheme,
};
use utoipa::openapi::{OpenApi, RefOr, Required};

use crate::operation::Operation;

use super::operations::operations_mut;
use super::reasons::PERMISSION_DENIED;

pub(super) struct Metadata;

impl Modify for Metadata {
    fn modify(&self, document: &mut OpenApi) {
        document.info.contact = None;
        document.info.license = Some(
            LicenseBuilder::new()
                .name("MIT")
                .identifier(Some("MIT"))
                .build(),
        );
        let components = document.components.get_or_insert_default();
        components.add_security_scheme(
            "session",
            SecurityScheme::ApiKey(ApiKey::Cookie(ApiKeyValue::new("mkc_session"))),
        );
        components.add_security_scheme(
            "buildUploadGrant",
            SecurityScheme::Http(
                HttpBuilder::new()
                    .scheme(HttpAuthScheme::Bearer)
                    .description(Some(
                        "Active build-attempt upload grant accepted by the upload exchange.",
                    ))
                    .build(),
            ),
        );
        components.add_security_scheme(
            "apiKey",
            SecurityScheme::Http(
                HttpBuilder::new()
                    .scheme(HttpAuthScheme::Bearer)
                    .description(Some(
                        "Personal or project API key with the operation's scope.",
                    ))
                    .build(),
            ),
        );
        components.add_security_scheme(
            "oauthAccessToken",
            SecurityScheme::Http(
                HttpBuilder::new()
                    .scheme(HttpAuthScheme::Bearer)
                    .description(Some(
                        "OAuth access token with the operation's scope and no MCP resource.",
                    ))
                    .build(),
            ),
        );
        components.add_security_scheme(
            "liveBearer",
            SecurityScheme::ApiKey(ApiKey::Header(ApiKeyValue::with_description(
                "Sec-WebSocket-Protocol",
                "Offer mokly.bearer.{token} beside mokly.live.v1. Use an API key or an OAuth access token with no MCP resource, with projects:read.",
            ))),
        );
        components.add_security_scheme(
            "connectLinkToken",
            SecurityScheme::Http(
                HttpBuilder::new()
                    .scheme(HttpAuthScheme::Bearer)
                    .description(Some(
                        "Link token from the connect exchange. Accepted only by the link upgrade.",
                    ))
                    .build(),
            ),
        );
    }
}

/// Availability is derived after every area's operations have been merged.
pub(super) struct DeferredOperations;

impl Modify for DeferredOperations {
    fn modify(&self, document: &mut OpenApi) {
        for contract in document.paths.paths.values_mut().flat_map(operations_mut) {
            let Some(id) = contract.operation_id.as_deref() else {
                continue;
            };
            let Ok(operation) = Operation::parse(id) else {
                continue;
            };
            let key = operation.accepts_api_key() && !operation.upload();
            let oauth = operation.accepts_oauth_access();
            if !operation.live() && (key || oauth) {
                let security = contract.security.get_or_insert_with(|| {
                    vec![SecurityRequirement::new("session", empty::<String>())]
                });
                if key {
                    security.push(SecurityRequirement::new("apiKey", empty::<String>()));
                }
                if oauth {
                    security.push(SecurityRequirement::new(
                        "oauthAccessToken",
                        empty::<String>(),
                    ));
                }
                for parameter in contract.parameters.iter_mut().flatten() {
                    if let RefOr::T(parameter) = parameter
                        && matches!(parameter.name.as_str(), "X-CSRF-Token" | "Origin")
                    {
                        parameter.required = Required::False;
                    }
                }
            }
            if operation.implemented() {
                if let Some(extensions) = &mut contract.extensions {
                    extensions.remove("x-deferred");
                    if operation.refuses_resource_bound_access()
                        && let Some(reasons) = extensions
                            .get_mut("x-reasons")
                            .and_then(Value::as_array_mut)
                        && !reasons.iter().any(|reason| reason == PERMISSION_DENIED)
                    {
                        let position = reasons.iter().position(|reason| {
                            reason
                                .as_str()
                                .is_some_and(|reason| reason > PERMISSION_DENIED)
                        });
                        reasons.insert(
                            position.unwrap_or(reasons.len()),
                            Value::from(PERMISSION_DENIED),
                        );
                    }
                }
            } else {
                contract
                    .extensions
                    .get_or_insert_default()
                    .insert("x-deferred".to_owned(), true.into());
            }
        }
    }
}
