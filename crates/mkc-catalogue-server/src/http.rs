//! Bounded catalogue HTTP adapter with exact-origin grant exchange.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use axum::body::{Body, Bytes, to_bytes};
use axum::extract::Request;
use axum::http::request::Parts;
use axum::http::{HeaderMap, HeaderName, Method, header};
use axum::response::Response;
use mkc_domain::client_origins::AdmittedOrigins;
use serde::Deserialize;

use crate::catalogue::{self, Catalogue};
use crate::error::{Error, ErrorResultExt, Result};
use crate::response;

pub(crate) trait Handler: Send + Sync {
    fn handle(&self, request: Request) -> Pin<Box<dyn Future<Output = Response> + Send + '_>>;
}

pub(crate) struct CatalogueHandler {
    pub(crate) catalogue: Arc<dyn Catalogue>,
    pub(crate) origins: AdmittedOrigins,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GrantBody {
    grant: String,
}

trait Dispatch {
    async fn dispatch(&self, request: Request) -> Result<Response>;
}

impl Handler for CatalogueHandler {
    fn handle(&self, request: Request) -> Pin<Box<dyn Future<Output = Response> + Send + '_>> {
        Box::pin(async move {
            match self.dispatch(request).await {
                Ok(response) => response,
                Err(error) => response::failure(error),
            }
        })
    }
}

impl Dispatch for CatalogueHandler {
    async fn dispatch(&self, request: Request) -> Result<Response> {
        let (parts, body) = request.into_parts();
        if parts.headers.get_all(header::HOST).iter().count() != 1 {
            return Err(Error::NotFound);
        }
        let field = |name| text_header(&parts.headers, name);
        let host = field(header::HOST).ok_or(Error::NotFound)?.to_owned();
        let catalogue = self.catalogue.clone();
        if parts.uri.path() == "/_access" {
            let grant = read_grant(&parts, body, &self.origins).await?;
            let cookie = tokio::task::spawn_blocking(move || catalogue.exchange(&host, &grant))
                .await
                .context("dispatch catalogue grant exchange")??;
            return response::exchanged(&cookie);
        }
        if parts.method != Method::GET && parts.method != Method::HEAD {
            return Err(Error::InvalidRequest);
        }
        let cookie = field(header::COOKIE)
            .and_then(|value| {
                value
                    .split(';')
                    .find_map(|cookie| cookie.trim().strip_prefix("__Host-mkc_catalogue="))
            })
            .map(str::to_owned);
        let range = joined_header(&parts.headers, header::RANGE);
        let if_none_match = joined_header(&parts.headers, header::IF_NONE_MATCH);
        let accept_encoding = joined_header(&parts.headers, header::ACCEPT_ENCODING);
        let request = catalogue::Request {
            host,
            path: parts.uri.path().to_owned(),
            query: parts.uri.query().map(str::to_owned),
            cookie,
            range,
            if_range: parts.headers.contains_key(header::IF_RANGE),
            if_none_match,
            head: parts.method == Method::HEAD,
        };
        let serving = catalogue.clone();
        let (served, clear_cookie) = tokio::task::spawn_blocking(move || {
            let mut clear_cookie = false;
            let served = serving.serve(request, &mut clear_cookie);
            (served, clear_cookie)
        })
        .await
        .context("dispatch catalogue file request")?;
        let mut response = match served {
            Ok(served) => {
                match response::render(served, accept_encoding.as_deref(), catalogue.as_ref()).await
                {
                    Ok(response) => response,
                    Err(error) => response::failure(error),
                }
            }
            Err(error) => response::failure(error),
        };
        if clear_cookie {
            response::clear_cookie(&mut response);
        }
        Ok(response)
    }
}

async fn read_grant(parts: &Parts, body: Body, origins: &AdmittedOrigins) -> Result<String> {
    decode_grant(&read_grant_bytes(parts, body, origins).await?)
}

pub(crate) async fn read_grant_bytes(
    parts: &Parts,
    body: Body,
    origins: &AdmittedOrigins,
) -> Result<Bytes> {
    if parts.method != Method::POST
        || parts.uri.query().is_some()
        || text_header(&parts.headers, header::CONTENT_TYPE) != Some("application/json")
    {
        return Err(Error::InvalidRequest);
    }
    if origins
        .classify(text_header(&parts.headers, header::ORIGIN))
        .is_none()
    {
        return Err(Error::Forbidden);
    }
    match tokio::time::timeout(Duration::from_secs(10), to_bytes(body, 1024)).await {
        Ok(Ok(bytes)) => Ok(bytes),
        _ => Err(Error::InvalidRequest),
    }
}

pub(crate) fn decode_grant(bytes: &[u8]) -> Result<String> {
    match serde_json::from_slice::<GrantBody>(bytes) {
        Ok(body) => Ok(body.grant),
        Err(_) => Err(Error::InvalidRequest),
    }
}

fn text_header(headers: &HeaderMap, name: HeaderName) -> Option<&str> {
    headers.get(name).and_then(|value| value.to_str().ok())
}

fn joined_header(headers: &HeaderMap, name: HeaderName) -> Option<String> {
    let mut joined = String::new();
    for value in headers.get_all(name).iter() {
        let value = value.to_str().ok()?;
        if !joined.is_empty() {
            joined.push(',');
        }
        joined.push_str(value);
    }
    (!joined.is_empty()).then_some(joined)
}

#[cfg(test)]
#[path = "_tests_/http/mod.rs"]
mod tests;
