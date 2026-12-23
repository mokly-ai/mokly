//! Read serve over plain HTTP.

use std::error::Error as StdError;
use std::time::Duration;

use async_trait::async_trait;
use reqwest::{Client, StatusCode, redirect, retry};
use thiserror::Error;
use url::Url;

use crate::BoxFuture;
use crate::cause::root_cause;

use super::origin::ServeOrigin;

/// The limit of one read of the catalogue index or build state.
const JSON_LIMIT: Duration = Duration::from_secs(30);
/// The limit of one read of a document, which can wait for its render.
const DOCUMENT_LIMIT: Duration = Duration::from_secs(180);

/// Reads the catalogue index, build state and documents of a running serve.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ServeReaderMock))]
#[async_trait]
pub trait ServeReader: Send + Sync {
    /// Read the body of the catalogue index. An answer other than 200 is an
    /// error.
    async fn index(&self, origin: &ServeOrigin) -> Result<Vec<u8>, ServeError>;

    /// Read the body of the build state. The future owns what it needs.
    /// An answer other than 200 carries its status in the error.
    fn build_state(&self, origin: &ServeOrigin) -> BoxFuture<'static, Result<Vec<u8>, ServeError>>;

    /// Read the detail file of the family whose parent is `family`, for the
    /// call about `path`. An answer other than 200 is an error.
    async fn detail(
        &self,
        origin: &ServeOrigin,
        family: &str,
        path: &str,
    ) -> Result<Vec<u8>, ServeError>;

    /// Read one document of serve, and give the status of its answer.
    async fn document(&self, origin: &ServeOrigin, url: &Url) -> Result<u16, ServeError>;
}

/// Why a read of serve failed.
#[derive(Debug, Error)]
pub enum ServeError {
    /// The request got no answer, or the answer ended early.
    #[error("[mokly-mcp/serve] serve did not answer at {origin}")]
    Unreachable {
        /// The origin of serve.
        origin: ServeOrigin,
        /// The error of the HTTP client.
        source: Box<dyn StdError + Send + Sync>,
    },
    /// Serve answered the index with a status other than 200.
    #[error("[mokly-mcp/serve] serve answered {status} for its catalogue index")]
    IndexStatus {
        /// The status of the answer.
        status: u16,
    },
    /// Serve answered a detail file with a status other than 200.
    #[error("[mokly-mcp/serve] serve answered {status} for the details of {path}")]
    DetailStatus {
        /// The entry path of the call.
        path: String,
        /// The status of the answer.
        status: u16,
    },
    /// Serve answered the build state with a status other than 200.
    #[error("[mokly-mcp/serve] serve answered {status} for its build state")]
    BuildStateStatus {
        /// The status of the answer.
        status: u16,
    },
}

impl ServeError {
    /// The text of the tool error.
    pub fn message(&self) -> String {
        match self {
            Self::Unreachable { origin, source } => format!(
                "Serve did not answer at {origin}: {}.",
                root_cause(source.as_ref())
            ),
            Self::IndexStatus { status } => {
                format!("Serve answered {status} for its catalogue index.")
            }
            Self::DetailStatus { path, status: 404 } => {
                format!("Serve has no details for {path} now. The catalogue changed. Try again.")
            }
            Self::DetailStatus { path, status } => {
                format!("Serve answered {status} for the details of {path}.")
            }
            Self::BuildStateStatus { status: 404 } => {
                "This serve cannot report build errors, because it has no build state. To check the catalogue, run npx mokly build --strict --no-changes --out {folder}, with a folder that Git ignores.".into()
            }
            Self::BuildStateStatus { status } => {
                format!("Serve answered {status} for its build state.")
            }
        }
    }
}

/// The HTTP client could not start.
#[derive(Debug, Error)]
#[error("[mokly-mcp/serve] the HTTP client could not start")]
pub struct ClientError {
    source: reqwest::Error,
}

/// Reads serve with one HTTP client that follows no redirect and uses no
/// proxy.
pub struct HttpServe {
    client: Client,
}

impl HttpServe {
    /// Build the client.
    pub fn new() -> Result<Self, ClientError> {
        match Client::builder()
            .no_proxy()
            .redirect(redirect::Policy::none())
            .retry(retry::never())
            .build()
        {
            Ok(client) => Ok(Self { client }),
            Err(source) => Err(ClientError { source }),
        }
    }

    async fn json(
        &self,
        origin: &ServeOrigin,
        url: Url,
        status_error: fn(u16) -> ServeError,
    ) -> Result<Vec<u8>, ServeError> {
        let request = self.client.get(url).timeout(JSON_LIMIT);
        let response = match request.send().await {
            Ok(response) => response,
            Err(source) => return Err(unreachable(origin, source)),
        };
        if response.status() != StatusCode::OK {
            return Err(status_error(response.status().as_u16()));
        }
        match response.bytes().await {
            Ok(body) => Ok(body.to_vec()),
            Err(source) => Err(unreachable(origin, source)),
        }
    }
}

#[async_trait]
impl ServeReader for HttpServe {
    async fn index(&self, origin: &ServeOrigin) -> Result<Vec<u8>, ServeError> {
        self.json(origin, origin.index(), |status| ServeError::IndexStatus {
            status,
        })
        .await
    }

    fn build_state(&self, origin: &ServeOrigin) -> BoxFuture<'static, Result<Vec<u8>, ServeError>> {
        let reader = Self {
            client: self.client.clone(),
        };
        let origin = origin.clone();
        Box::pin(async move {
            reader
                .json(&origin, origin.build_state(), |status| {
                    ServeError::BuildStateStatus { status }
                })
                .await
        })
    }

    async fn detail(
        &self,
        origin: &ServeOrigin,
        family: &str,
        path: &str,
    ) -> Result<Vec<u8>, ServeError> {
        let request = self.client.get(origin.detail(family)).timeout(JSON_LIMIT);
        let response = match request.send().await {
            Ok(response) => response,
            Err(source) => return Err(unreachable(origin, source)),
        };
        let status = response.status().as_u16();
        if status != 200 {
            return Err(ServeError::DetailStatus {
                path: path.to_owned(),
                status,
            });
        }
        match response.bytes().await {
            Ok(body) => Ok(body.to_vec()),
            Err(source) => Err(unreachable(origin, source)),
        }
    }

    async fn document(&self, origin: &ServeOrigin, url: &Url) -> Result<u16, ServeError> {
        let request = self.client.get(url.clone()).timeout(DOCUMENT_LIMIT);
        match request.send().await {
            Ok(response) => Ok(response.status().as_u16()),
            Err(source) => Err(unreachable(origin, source)),
        }
    }
}

fn unreachable(origin: &ServeOrigin, source: reqwest::Error) -> ServeError {
    ServeError::Unreachable {
        origin: origin.clone(),
        source: Box::new(source),
    }
}
