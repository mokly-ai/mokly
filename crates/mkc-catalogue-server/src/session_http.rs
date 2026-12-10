//! Exchange screen grants and forward admitted requests to the current replica.

use std::sync::Arc;

use axum::body::{Body, to_bytes};
use axum::extract::Request;
use axum::http::{HeaderMap, Method, header};
use axum::response::Response;
use futures_util::future::BoxFuture;
use http_body_util::BodyExt;
use mkc_domain::client_origins::AdmittedOrigins;
use mkc_session_host::BodyError;
use mkc_session_host::access::ScreenAccess;
use mkc_session_host::access_error::AccessError;
use mkc_session_host::replica_client::ReplicaScreenClient;
use mkc_session_host::screen_request::ScreenRequest;

use crate::error::{Error, ErrorResultExt, Result};
use crate::http::{Handler, decode_grant, read_grant_bytes};
use crate::response;
use crate::routes::SessionHost;
use crate::session_response::{self, SCREEN_COOKIE};

const ACCESS_PATH: &str = "/_access";
const RENDER_PATH: &str = "/mokly-viewer/components/render";
const RENDER_BODY_LIMIT: usize = 64 * 1024;

pub(crate) fn admits(request: &Request) -> bool {
    let headers = request.headers();
    if headers
        .get_all("service-worker")
        .iter()
        .any(|value| value.as_bytes().eq_ignore_ascii_case(b"script"))
    {
        return false;
    }
    let path = request.uri().path();
    match *request.method() {
        Method::OPTIONS => headers.contains_key(header::ACCESS_CONTROL_REQUEST_METHOD),
        Method::POST => matches!(path, ACCESS_PATH | RENDER_PATH),
        Method::GET | Method::HEAD => path != ACCESS_PATH,
        _ => false,
    }
}

pub(crate) struct SessionHandler {
    pub(crate) access: Arc<dyn ScreenAccess>,
    pub(crate) replica: Arc<dyn ReplicaScreenClient>,
    pub(crate) origins: AdmittedOrigins,
}

impl Handler for SessionHandler {
    fn handle(&self, request: Request) -> BoxFuture<'_, Response> {
        Box::pin(async move {
            match self.dispatch(request).await {
                Ok(response) => response,
                Err(error) => response::failure(error),
            }
        })
    }
}

impl SessionHandler {
    async fn dispatch(&self, request: Request) -> Result<Response> {
        let host = request
            .extensions()
            .get::<SessionHost>()
            .ok_or(Error::NotFound)?;
        let branch = host.branch;
        let mut request_url = host.origin.clone();
        let (parts, body) = request.into_parts();
        let access = self.access.clone();
        if parts.uri.path() == ACCESS_PATH {
            let bytes = read_grant_bytes(&parts, body, &self.origins).await?;
            if bytes.iter().find(|byte| !byte.is_ascii_whitespace()) != Some(&b'{') {
                return Err(Error::InvalidRequest);
            }
            let grant = decode_grant(&bytes)?;
            let cookie = tokio::task::spawn_blocking(move || access.exchange(branch, &grant))
                .await
                .context("dispatch screen grant exchange")??;
            return session_response::exchanged(&cookie);
        }

        let body = if parts.method == Method::POST {
            match to_bytes(body, RENDER_BODY_LIMIT).await {
                Ok(bytes) => Body::from(bytes),
                Err(_) => return Err(Error::InvalidRequest),
            }
        } else {
            body
        };
        let head = parts.method == Method::HEAD;
        let cookie = screen_cookie(&parts.headers).map(str::to_owned);
        let route =
            tokio::task::spawn_blocking(move || access.authorize(branch, cookie.as_deref()))
                .await
                .context("dispatch screen authorization")?;
        let route = match route {
            Ok(route) => route,
            Err(AccessError::Unauthorized) => return session_response::unauthorized(),
            Err(error) => return Err(error.into()),
        };

        request_url.set_path(parts.uri.path());
        request_url.set_query(parts.uri.query());
        let request = Request::from_parts(parts, body)
            .map(|body| body.map_err(BodyError::from).boxed_unsync());
        let request = match ScreenRequest::new(request) {
            Ok(request) => request,
            Err(_) => return Err(Error::InvalidRequest),
        };
        match self
            .replica
            .send(route.address, route.link_id, request)
            .await
        {
            Ok(response) => Ok(session_response::from_serve(response, head, &request_url)),
            Err(_) => Err(Error::Unavailable),
        }
    }
}

fn screen_cookie(headers: &HeaderMap) -> Option<&str> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(';'))
        .filter_map(|cookie| cookie.trim().split_once('='))
        .find_map(|(name, value)| (name == SCREEN_COOKIE).then_some(value))
}
