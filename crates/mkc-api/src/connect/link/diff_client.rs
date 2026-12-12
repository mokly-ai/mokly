//! Client for the file diff route on another replica's internal port.

use std::net::SocketAddr;
use std::time::Duration;

use axum::http::{Request, StatusCode, header};
use bytes::Bytes;
use futures_util::future::BoxFuture;
use http_body_util::{BodyExt, Full, LengthLimitError, Limited};
use hyper_util::client::legacy::Client;
use hyper_util::client::legacy::connect::HttpConnector;
use hyper_util::rt::{TokioExecutor, TokioTimer};
use runner_protocol::files::reads::FileDiffOutcome;
use tokio::time;
use uuid::Uuid;

use super::diff::{DiffAnswer, RunnerDiffError, RunnerDiffRequest};

#[cfg(test)]
#[path = "_tests_/diff_client_tests.rs"]
mod diff_client_tests;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);
const EXCHANGE_TIMEOUT: Duration = Duration::from_secs(15);
const ANSWER_LIMIT: usize = 16 * 1024 * 1024;

/// Send one file diff request to the replica that holds the link.
#[cfg_attr(test, unimock::unimock(api = ReplicaDiffClientMock))]
pub(super) trait ReplicaDiffClient: Send + Sync {
    /// Post the request and read the runner outcome from the bounded response.
    fn send(
        &self,
        address: SocketAddr,
        link_id: Uuid,
        request: RunnerDiffRequest,
    ) -> BoxFuture<'_, Result<FileDiffOutcome, RunnerDiffError>>;
}

/// Pooled HTTP/1.1 client for the internal diff route.
pub(super) struct HyperReplicaDiffClient {
    client: Client<HttpConnector, Full<Bytes>>,
}

impl Default for HyperReplicaDiffClient {
    fn default() -> Self {
        let mut connector = HttpConnector::new();
        connector.set_connect_timeout(Some(CONNECT_TIMEOUT));
        let client = Client::builder(TokioExecutor::new())
            .pool_timer(TokioTimer::new())
            .retry_canceled_requests(false)
            .build(connector);
        Self { client }
    }
}

impl ReplicaDiffClient for HyperReplicaDiffClient {
    fn send(
        &self,
        address: SocketAddr,
        link_id: Uuid,
        request: RunnerDiffRequest,
    ) -> BoxFuture<'_, Result<FileDiffOutcome, RunnerDiffError>> {
        Box::pin(async move {
            time::timeout(EXCHANGE_TIMEOUT, self.exchange(address, link_id, request))
                .await
                .unwrap_or(Err(RunnerDiffError::Timeout))
        })
    }
}

impl HyperReplicaDiffClient {
    async fn exchange(
        &self,
        address: SocketAddr,
        link_id: Uuid,
        request: RunnerDiffRequest,
    ) -> Result<FileDiffOutcome, RunnerDiffError> {
        let Ok(body) = serde_json::to_vec(&request) else {
            return Err(RunnerDiffError::Failed);
        };
        let Ok(request) = Request::post(format!("http://{address}/links/{link_id}/diff"))
            .header(header::CONTENT_TYPE, "application/json")
            .body(Full::from(body))
        else {
            return Err(RunnerDiffError::Failed);
        };
        let response = match self.client.request(request).await {
            Ok(response) => response,
            Err(error) => {
                tracing::debug!(%address, %link_id, %error, "diff request to replica failed");
                return Err(RunnerDiffError::Unreachable);
            }
        };
        let status = response.status();
        if status != StatusCode::OK {
            tracing::warn!(
                %address, %link_id, %status,
                "diff response from replica returned an unexpected status"
            );
            return Err(RunnerDiffError::Failed);
        }
        let body = match Limited::new(response.into_body(), ANSWER_LIMIT)
            .collect()
            .await
        {
            Ok(body) => body.to_bytes(),
            Err(error) if error.is::<LengthLimitError>() => {
                tracing::warn!(
                    %address, %link_id, limit_bytes = ANSWER_LIMIT,
                    "diff response from replica exceeded the byte limit"
                );
                return Err(RunnerDiffError::Failed);
            }
            Err(error) => {
                tracing::debug!(%address, %link_id, %error, "read diff response from replica failed");
                return Err(RunnerDiffError::Unreachable);
            }
        };
        match serde_json::from_slice(&body) {
            Ok(DiffAnswer::Runner { result }) => Ok(result),
            Ok(DiffAnswer::Offline) => Err(RunnerDiffError::Offline),
            Ok(DiffAnswer::NotHeld) => Err(RunnerDiffError::NotHeld),
            Ok(DiffAnswer::Timeout) => Err(RunnerDiffError::Timeout),
            Err(error) => {
                tracing::warn!(
                    %address, %link_id, error = ?error.classify(),
                    line = error.line(), column = error.column(),
                    "decode diff response from replica failed"
                );
                Err(RunnerDiffError::Failed)
            }
        }
    }
}
