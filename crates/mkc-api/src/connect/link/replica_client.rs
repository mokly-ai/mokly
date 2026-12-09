//! Sender for screen requests issued to another replica.

use std::net::SocketAddr;
use std::time::Duration;

use axum::http::header::{self, HeaderValue};
use axum::http::{Method, Response, Uri};
use futures_util::future::BoxFuture;
use hyper::body::Body;
use hyper_util::client::legacy::Client;
use hyper_util::client::legacy::connect::HttpConnector;
use hyper_util::rt::{TokioExecutor, TokioTimer};
use mokly_link::channel::LinkBody;
use uuid::Uuid;

use super::internal::{CONNECT_METHOD, ERROR_HEADER, METHOD_HEADER, incoming_body};
use super::screen_failure::ScreenFailure;
use super::{ScreenError, ScreenRequest};

/// Sends one screen request to the replica that owns the link.
#[cfg_attr(test, unimock::unimock(api = ReplicaScreenClientMock))]
pub trait ReplicaScreenClient: Send + Sync {
    /// Send the request once and return its response with a streaming body.
    fn send(
        &self,
        address: SocketAddr,
        link_id: Uuid,
        request: ScreenRequest,
    ) -> BoxFuture<'_, Result<Response<LinkBody>, ScreenError>>;
}

/// Pooled HTTP/1.1 client for the internal screen port.
pub struct HyperReplicaScreenClient {
    client: Client<HttpConnector, LinkBody>,
}

impl Default for HyperReplicaScreenClient {
    fn default() -> Self {
        let mut connector = HttpConnector::new();
        connector.set_connect_timeout(Some(Duration::from_secs(5)));
        let client = Client::builder(TokioExecutor::new())
            .pool_timer(TokioTimer::new())
            .retry_canceled_requests(false)
            .build(connector);
        Self { client }
    }
}

impl ReplicaScreenClient for HyperReplicaScreenClient {
    fn send(
        &self,
        address: SocketAddr,
        link_id: Uuid,
        request: ScreenRequest,
    ) -> BoxFuture<'_, Result<Response<LinkBody>, ScreenError>> {
        Box::pin(async move {
            let target = format!(
                "http://{address}/links/{link_id}/screen{}",
                request.path_and_query()
            );
            let Ok(target) = target.parse::<Uri>() else {
                return Err(ScreenError::Failed);
            };
            let mut request = request.into_http(target);
            if request.method() == Method::CONNECT {
                *request.method_mut() = Method::POST;
                request.headers_mut().insert(METHOD_HEADER, CONNECT_METHOD);
            }
            if !request.body().is_end_stream()
                && request.body().size_hint().exact().is_none()
                && !request.headers().contains_key(header::CONTENT_LENGTH)
            {
                request.headers_mut().insert(
                    header::TRANSFER_ENCODING,
                    HeaderValue::from_static("chunked"),
                );
            }
            match self.client.request(request).await {
                Ok(response) => screen_result(response.map(incoming_body)),
                Err(error) => {
                    tracing::debug!(%address, %link_id, %error, "request to connect replica failed");
                    Err(ScreenError::Unreachable)
                }
            }
        })
    }
}

fn screen_result(response: Response<LinkBody>) -> Result<Response<LinkBody>, ScreenError> {
    match response.headers().get(ERROR_HEADER) {
        Some(marker) => Err(ScreenFailure::from_marker(marker)),
        None => Ok(response),
    }
}

#[cfg(test)]
#[path = "_tests_/replica_client_tests.rs"]
mod tests;
