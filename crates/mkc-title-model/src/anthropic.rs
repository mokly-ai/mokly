//! The title model on Anthropic's Messages API, over a blocking `reqwest` client.

use std::sync::Arc;
use std::time::Duration;

use internal_error::InternalError;
use reqwest::blocking::{Client, Request};
use reqwest::header::{CONTENT_TYPE, HeaderMap, HeaderValue, RETRY_AFTER};
use reqwest::redirect::Policy;
use url::Url;

use crate::model::{Answer, Error, ErrorResultExt, Result, TitleModel};
use crate::wire;

/// The origin of Anthropic's API.
pub const ANTHROPIC_ORIGIN: &str = "https://api.anthropic.com";

/// The time limit of one try, from the connection to the end of the answer.
pub const TRY_LIMIT: Duration = Duration::from_secs(20);

/// The API version of every title call.
const API_VERSION: &str = "2026-10-21";

/// Builds the title model at the composition root.
#[unimock::unimock(api = TitleModelFactoryMock)]
pub trait TitleModelFactory: Send + Sync {
    /// A model that calls the Messages API at `origin` with the API key `key`, each try within
    /// `limit`.
    fn build(&self, origin: &str, key: &str, limit: Duration) -> Result<Arc<dyn TitleModel>>;
}

/// The production factory of the Anthropic title model.
pub struct AnthropicFactory;

impl TitleModelFactory for AnthropicFactory {
    fn build(&self, origin: &str, key: &str, limit: Duration) -> Result<Arc<dyn TitleModel>> {
        Ok(Arc::new(AnthropicTitleModel::new(origin, key, limit)?))
    }
}

/// One HTTP request for each title call, with no retry of its own and no redirect.
pub(crate) struct AnthropicTitleModel {
    client: Client,
    endpoint: Url,
    /// The API key, marked sensitive so that no header dump shows it.
    key: HeaderValue,
    limit: Duration,
}

impl AnthropicTitleModel {
    pub(crate) fn new(origin: &str, key: &str, limit: Duration) -> Result<Self> {
        let endpoint = Url::parse(origin)
            .context("parse the Anthropic origin")?
            .join("/v1/messages")
            .context("resolve the Messages endpoint")?;
        let mut key = HeaderValue::from_str(key).context("read the title key")?;
        key.set_sensitive(true);
        let client = Client::builder()
            .timeout(limit)
            .redirect(Policy::none())
            .build()
            .context("build the title HTTP client")?;
        Ok(Self {
            client,
            endpoint,
            key,
            limit,
        })
    }

    /// The request of one try for a session's first message.
    pub(crate) fn request(&self, message: &str) -> Result<Request> {
        let body =
            serde_json::to_vec(&wire::Request::new(message)).context("encode the title request")?;
        self.client
            .post(self.endpoint.clone())
            .timeout(self.limit)
            .header("x-api-key", self.key.clone())
            .header("anthropic-version", API_VERSION)
            .header(CONTENT_TYPE, "application/json")
            .body(body)
            .build()
            .context("build the title request")
    }
}

impl TitleModel for AnthropicTitleModel {
    fn title(&self, message: &str) -> Result<Answer> {
        let response = match self.client.execute(self.request(message)?) {
            Ok(response) => response,
            Err(error) => return Err(transport_failure(error)),
        };
        let status = response.status();
        if !status.is_success() {
            return Err(Error::Status {
                status: status.as_u16(),
                retry_after: retry_after(response.headers()),
            });
        }
        let body = match response.bytes() {
            Ok(body) => body,
            Err(error) => return Err(transport_failure(error)),
        };
        let reply: wire::Reply =
            serde_json::from_slice(&body).context("decode the title answer")?;
        reply.answer()
    }
}

/// A timeout, a connection that failed before a complete answer, or an internal failure.
fn transport_failure(error: reqwest::Error) -> Error {
    if error.is_timeout() {
        Error::Timeout
    } else if error.is_connect() || error.is_request() || error.is_body() {
        Error::Connection(InternalError::from_source(
            internal_error::defined_at!(),
            error,
        ))
    } else {
        Error::internal(error)
    }
}

/// The seconds of a `retry-after` header that holds a number of seconds.
fn retry_after(headers: &HeaderMap) -> Option<u64> {
    headers.get(RETRY_AFTER)?.to_str().ok()?.trim().parse().ok()
}

#[cfg(test)]
#[path = "_tests_/request_tests.rs"]
mod request_tests;

#[cfg(test)]
#[path = "_tests_/answer_tests.rs"]
mod answer_tests;
