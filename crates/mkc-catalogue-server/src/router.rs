//! Host routing, exact CORS, request correlation and isolation headers.

use std::result;
use std::sync::Arc;

use axum::extract::Request;
use axum::http::{HeaderValue, Method, header};
use axum::routing::get;
use axum::{Router, middleware};
use mkc_domain::client_origins::AdmittedOrigins;
use mkc_publications::locations::Locations;
use mkc_session_host::screen_request::RENDER_TOKEN_HEADER;
use tower::ServiceExt;
use tower_http::cors::{AllowCredentials, CorsLayer};
use tower_http::request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer};
use tower_http::set_header::SetResponseHeaderLayer;
use url::Url;

use crate::error::{ErrorResultExt, Result};
use crate::http::Handler;
use crate::response;
use crate::routes::{self, Host, SessionHost};
use crate::{session_http, session_response};

pub(crate) trait RouterBuilder {
    fn build(&self) -> Result<Router>;
}

/// Host scope and handler of the session router.
#[derive(Clone)]
pub(crate) struct SessionHosts {
    pub(crate) locations: Locations,
    pub(crate) handler: Arc<dyn Handler>,
}

pub(crate) struct RouterFactory {
    pub(crate) handler: Arc<dyn Handler>,
    pub(crate) origins: AdmittedOrigins,
    pub(crate) sessions: Option<SessionHosts>,
}

impl RouterBuilder for RouterFactory {
    fn build(&self) -> Result<Router> {
        let origins = self
            .origins
            .iter()
            .map(HeaderValue::from_str)
            .collect::<result::Result<Vec<_>, _>>()
            .context("configure catalogue CORS")?;
        let csp = HeaderValue::from_str(&response::csp(&self.origins))
            .context("configure catalogue CSP")?;
        let request_id = header::HeaderName::from_static("x-request-id");
        let cors = CorsLayer::new()
            .allow_origin(origins.clone())
            .allow_methods([Method::GET, Method::HEAD, Method::POST])
            .expose_headers([request_id.clone()]);
        let publication = answer_fields(
            stack(
                self.handler.clone(),
                cors.clone()
                    .allow_credentials(true)
                    .allow_headers([header::CONTENT_TYPE, request_id.clone()]),
            ),
            csp.clone(),
        );

        let Some(sessions) = &self.sessions else {
            return Ok(publication);
        };
        let refusal_origins = origins.clone();
        let session = session_fields(
            stack(
                sessions.handler.clone(),
                cors.allow_credentials(AllowCredentials::predicate(move |origin, _| {
                    origins.contains(origin)
                }))
                .allow_headers([
                    header::CONTENT_TYPE,
                    RENDER_TOKEN_HEADER,
                    request_id,
                ]),
            ),
            csp.clone(),
        );
        let refused = session_fields(
            Router::new().fallback(move |request: Request| async move {
                let origin = request
                    .headers()
                    .get(header::ORIGIN)
                    .filter(|origin| refusal_origins.contains(origin));
                session_response::refused(origin)
            }),
            csp,
        );

        let locations = sessions.locations.clone();
        Ok(Router::new().fallback(move |mut request: Request| {
            let selected = match session_host(&request, &locations) {
                Some(host) if session_http::admits(&request) => {
                    request.extensions_mut().insert(host);
                    session.clone()
                }
                Some(_) => refused.clone(),
                None => publication.clone(),
            };
            async move {
                match selected.oneshot(request).await {
                    Ok(response) => response,
                    Err(never) => match never {},
                }
            }
        }))
    }
}

fn session_host(request: &Request, locations: &Locations) -> Option<SessionHost> {
    let mut hosts = request.headers().get_all(header::HOST).iter();
    let host = hosts.next()?.to_str().ok()?;
    if hosts.next().is_some() {
        return None;
    }
    let Host::Session(branch) = routes::host(host, locations).ok()? else {
        return None;
    };
    let origin = Url::parse(&format!("{}://{host}", locations.catalogue_scheme)).ok()?;
    Some(SessionHost { branch, origin })
}

fn stack(handler: Arc<dyn Handler>, cors: CorsLayer) -> Router {
    Router::new()
        .route(
            "/_health",
            get(|| async { ([(header::CACHE_CONTROL, "no-store")], "ok") }),
        )
        .fallback(move |request| {
            let handler = handler.clone();
            async move { handler.handle(request).await }
        })
        .layer(cors)
}

fn session_fields(router: Router, csp: HeaderValue) -> Router {
    answer_fields(router, csp).layer(SetResponseHeaderLayer::overriding(
        header::CACHE_CONTROL,
        HeaderValue::from_static("no-store"),
    ))
}

/// Keep the publication and session router's security fields in the same order.
fn answer_fields(router: Router, csp: HeaderValue) -> Router {
    router
        .layer(SetResponseHeaderLayer::overriding(
            header::VARY,
            HeaderValue::from_static("Origin, Cookie, Accept-Encoding"),
        ))
        .layer(middleware::from_fn(rpc_error::axum::log_errors))
        .layer(PropagateRequestIdLayer::x_request_id())
        .layer(SetRequestIdLayer::x_request_id(MakeRequestUuid))
        .layer(SetResponseHeaderLayer::overriding(
            header::CONTENT_SECURITY_POLICY,
            csp,
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::REFERRER_POLICY,
            HeaderValue::from_static("no-referrer"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::HeaderName::from_static("permissions-policy"),
            HeaderValue::from_static("camera=(), microphone=(), geolocation=(), payment=()"),
        ))
}

#[cfg(test)]
#[path = "_tests_/router_tests.rs"]
mod tests;
