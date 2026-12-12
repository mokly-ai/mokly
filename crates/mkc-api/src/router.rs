//! Document-driven Axum routing with bounded bodies and typed rejections.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::result;
use std::sync::Arc;

use axum::extract::{ConnectInfo, Path, Request};
use axum::http::{HeaderValue, Method, header};
use axum::middleware::Next;
use axum::routing::on;
use axum::{Router, middleware};
use mkc_config::proxy::TrustedProxies;
use mkc_domain::client_origins::AdmittedOrigins;
use tower_http::cors::{AllowCredentials, CorsLayer};
use tower_http::request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer};
use tower_http::set_header::SetResponseHeaderLayer;
use utoipa::{OpenApi, openapi};

use crate::connect::link::{self, LinkListener};
use crate::contract::document::ApiDoc;
use crate::dispatch::{self, Dispatcher, WebhookHeaders};
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::live::handler::LiveHandler;
use crate::operation::Operation;
use crate::payload::Reply;
use crate::request_body;
use crate::request_headers;
use crate::response;
use crate::route_contract::routes;
use crate::upload::UploadHandler;

pub(crate) struct RouterFactory {
    pub(crate) trusted_proxies: TrustedProxies,
    pub(crate) dispatcher: Arc<dyn Dispatcher>,
    pub(crate) upload: Arc<dyn UploadHandler>,
    pub(crate) live: Arc<dyn LiveHandler>,
    /// Listener used by the public connect link upgrade.
    pub(crate) link: Arc<dyn LinkListener>,
    pub(crate) origins: AdmittedOrigins,
    pub(crate) billing_configured: bool,
}

pub(crate) trait RouterBuilder {
    fn build(&self) -> Result<Router>;
}

impl RouterBuilder for RouterFactory {
    fn build(&self) -> Result<Router> {
        self.build_document(&ApiDoc::openapi())
    }
}

impl RouterFactory {
    fn build_document(&self, document: &openapi::OpenApi) -> Result<Router> {
        let mut router = Router::new();
        for route in routes(document)? {
            let dispatcher = self.dispatcher.clone();
            let upload = self.upload.clone();
            let live = self.live.clone();
            let link = self.link.clone();
            let proxies = self.trusted_proxies.clone();
            let billing_configured = self.billing_configured;
            router = router.route(
                &route.path,
                on(
                    route.filter,
                    move |params: result::Result<
                        Path<HashMap<String, String>>,
                        axum::extract::rejection::PathRejection,
                    >,
                          ConnectInfo(peer): ConnectInfo<SocketAddr>,
                          request: Request| {
                        let dispatcher = dispatcher.clone();
                        let upload = upload.clone();
                        let live = live.clone();
                        let link = link.clone();
                        let proxies = proxies.clone();
                        async move {
                            let params = match params {
                                Ok(Path(params)) => params,
                                Err(_) => return response::failure(ApiError::ValidationFailed),
                            };
                            if route.operation_id.upload() {
                                return upload.handle(route.operation_id, params, request).await;
                            }
                            if route.operation_id.live() {
                                return live.handle(params, request).await;
                            }
                            if route.operation_id.connect_link() {
                                return link::open(link.as_ref(), request).await;
                            }
                            let (parts, body) = request.into_parts();
                            let forwarded =
                                if parts.headers.get_all("x-forwarded-for").iter().count() == 1 {
                                    parts
                                        .headers
                                        .get("x-forwarded-for")
                                        .and_then(|value| value.to_str().ok())
                                } else {
                                    None
                                };
                            let client_ip = proxies.client_ip(peer.ip(), forwarded);
                            let field = |key: &str| {
                                request_headers::text(&parts.headers, key).map(str::to_owned)
                            };
                            let cookie = request_headers::session_credential(&parts.headers)
                                .map(str::to_owned);
                            if route.operation_id != Operation::ReceiveBillingWebhook
                                || billing_configured
                            {
                                for name in route.operation_id.required_single_headers() {
                                    if parts.headers.get_all(*name).iter().count() != 1 {
                                        return response::failure(ApiError::ValidationFailed);
                                    }
                                }
                            }
                            let bytes =
                                match request_body::read(route.operation_id, &parts.headers, body)
                                    .await
                                {
                                    Ok(bytes) => bytes,
                                    Err(error) => {
                                        return response::request_failure(
                                            route.operation_id,
                                            error,
                                        );
                                    }
                                };
                            let webhook = if route.operation_id == Operation::ReceiveGitHubWebhook {
                                let one = |name: &str| {
                                    (parts.headers.get_all(name).iter().count() == 1)
                                        .then(|| field(name))
                                        .flatten()
                                };
                                match (
                                    one("x-github-delivery"),
                                    one("x-github-event"),
                                    one("x-hub-signature-256"),
                                ) {
                                    (Some(delivery_id), Some(event), Some(signature)) => {
                                        Some(WebhookHeaders {
                                            delivery_id,
                                            event,
                                            signature,
                                        })
                                    }
                                    _ => None,
                                }
                            } else {
                                None
                            };
                            let bearer = match request_headers::bearer(&parts.headers) {
                                Ok(bearer) => bearer.map(str::to_owned),
                                Err(_) if cookie.is_some() => {
                                    return response::request_failure(
                                        route.operation_id,
                                        ApiError::ValidationFailed,
                                    );
                                }
                                Err(_) if route.operation_id.checks_bearer_scope() => {
                                    return response::failure(ApiError::Unauthenticated);
                                }
                                Err(_) => None,
                            };
                            if cookie.is_some() && bearer.is_some() {
                                return response::request_failure(
                                    route.operation_id,
                                    ApiError::ValidationFailed,
                                );
                            }
                            let request = dispatch::Request {
                                operation: route.operation_id,
                                params,
                                body: bytes.to_vec(),
                                credential: cookie,
                                bearer,
                                csrf: field("x-csrf-token"),
                                origin: field("origin"),
                                peer: client_ip.to_string(),
                                query: parts.uri.query().unwrap_or_default().to_owned(),
                                mutating: parts.method != Method::GET,
                                webhook,
                                billing_signature: if route.operation_id
                                    == Operation::ReceiveBillingWebhook
                                {
                                    field("stripe-signature")
                                } else {
                                    None
                                },
                            };
                            response::render(dispatch_request(dispatcher, request).await)
                        }
                    },
                ),
            );
        }
        router = router.fallback(|| async { response::failure(ApiError::NotFound) });
        router = router.method_not_allowed_fallback(|| async {
            response::failure(ApiError::MethodNotAllowed)
        });
        let origins = self
            .origins
            .iter()
            .map(HeaderValue::from_str)
            .collect::<result::Result<Vec<_>, _>>()
            .context("configure client origins")?;
        let app_origin = self.origins.app_origin().to_owned();
        Ok(router
            .layer(
                CorsLayer::new()
                    .allow_origin(origins)
                    .allow_credentials(AllowCredentials::predicate(move |origin, _| {
                        origin == app_origin.as_str()
                    }))
                    .allow_methods([Method::GET, Method::POST, Method::PATCH, Method::DELETE])
                    .allow_headers([
                        header::AUTHORIZATION,
                        header::CONTENT_TYPE,
                        header::HeaderName::from_static("x-csrf-token"),
                        header::HeaderName::from_static("x-request-id"),
                    ])
                    .expose_headers([
                        header::HeaderName::from_static("x-request-id"),
                        header::RETRY_AFTER,
                    ]),
            )
            .layer(middleware::from_fn(rpc_error::axum::log_errors))
            .layer(PropagateRequestIdLayer::x_request_id())
            .layer(SetRequestIdLayer::x_request_id(MakeRequestUuid))
            .layer(middleware::from_fn(
                |mut request: Request, next: Next| async move {
                    if request
                        .headers()
                        .get("x-request-id")
                        .is_some_and(|value| value.to_str().ok().is_none_or(str::is_empty))
                    {
                        request.headers_mut().remove("x-request-id");
                    }
                    next.run(request).await
                },
            ))
            .layer(SetResponseHeaderLayer::overriding(
                header::CACHE_CONTROL,
                HeaderValue::from_static("no-store"),
            )))
    }
}

/// Release the initial blocking worker before an async continuation.
async fn dispatch_request(
    dispatcher: Arc<dyn Dispatcher>,
    request: dispatch::Request,
) -> Result<Reply> {
    let outcome = tokio::task::spawn_blocking(move || dispatcher.dispatch(request))
        .await
        .context("dispatch API request")??;
    outcome.finish().await
}

#[cfg(test)]
#[path = "_tests_/router_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/proxy_tests.rs"]
mod proxy_tests;

#[cfg(test)]
#[path = "_tests_/return_to_tests.rs"]
mod return_to_tests;

#[cfg(test)]
#[path = "_tests_/cors_tests.rs"]
mod cors_tests;

#[cfg(test)]
#[path = "_tests_/router_contract_tests.rs"]
mod contract_tests;

#[cfg(test)]
#[path = "_tests_/router_inventory_tests.rs"]
mod inventory_tests;

#[cfg(test)]
#[path = "_tests_/configuration_tests.rs"]
mod configuration_tests;

#[cfg(test)]
#[path = "_tests_/preview_queue_tests.rs"]
mod preview_queue_tests;
