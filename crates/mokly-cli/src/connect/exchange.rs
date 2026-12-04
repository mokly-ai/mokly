//! Send one bounded exchange request and classify its answer.

use std::time::Duration;

use async_trait::async_trait;
use http::header::{CONTENT_TYPE, RETRY_AFTER};
use mokly_link::wire::exchange::{
    AcceptedExchange, ExchangeAnswer, ExchangeEndpoint, ExchangeRequest,
};
use reqwest::{Certificate, Client, Response, redirect, retry};
use thiserror::Error;

use crate::codes::Code;
use crate::output::Style;
use crate::redaction::Redactor;

const ANSWER_BYTES: usize = 64 * 1024;

/// The exchange stopped without granting a link.
#[derive(Clone, Copy, Debug, Error, Eq, PartialEq)]
pub enum ExchangeFailure {
    /// The prepared request could not be sent as a wire document.
    #[error("[mokly-cli/connect] invalid exchange request")]
    InvalidRequest,
    /// The host refused the exchange by HTTP status.
    #[error("[mokly-cli/connect] exchange refused with status {0}")]
    Status(u16),
    /// The host returned 200 with an unusable body.
    #[error("[mokly-cli/connect] invalid exchange answer")]
    InvalidAnswer,
    /// The host returned 200 and the answer body timed out.
    #[error("[mokly-cli/connect] exchange answer timed out")]
    AnswerTimedOut,
    /// The host requires a different version of the link.
    #[error("[mokly-cli/connect] unsupported link version")]
    UnsupportedVersion,
}

impl ExchangeFailure {
    /// Render the failure without any response or transport text.
    pub fn diagnostic(self, style: &Style, redactor: &Redactor) -> String {
        match self {
            Self::InvalidRequest => style.error(
                Code::CliInvalid,
                "The connect exchange request is invalid.",
                redactor,
            ),
            Self::Status(status) => style.error(
                Code::ConnectRefused,
                &format!("The host refused the exchange with status {status}."),
                redactor,
            ),
            Self::InvalidAnswer => style.error(
                Code::ConnectRefused,
                "The host answered the exchange with an invalid link.",
                redactor,
            ),
            Self::AnswerTimedOut => style.error(
                Code::ConnectRefused,
                "The host's exchange answer did not finish in time.",
                redactor,
            ),
            Self::UnsupportedVersion => {
                let code = Code::ConnectUnsupportedVersion;
                style.error_with_recovery(
                    code,
                    "The host does not support link version 1.",
                    code.presentation().2,
                    redactor,
                )
            }
        }
    }
}

/// A single exchange attempt did not return a validated link.
#[derive(Clone, Copy, Debug, Error, Eq, PartialEq)]
pub enum AttemptError {
    /// The result permits a retry with an optional minimum wait.
    #[error("[mokly-cli/connect] exchange can be retried")]
    Retry(Option<Duration>),
    /// Further attempts with this code are not possible.
    #[error("[mokly-cli/connect] exchange stopped")]
    Refused(ExchangeFailure),
}

/// An exchange adapter sends the code only to a validated endpoint.
#[async_trait]
pub trait Exchange: Send + Sync {
    /// Send one request. The caller controls when any retry starts.
    async fn attempt(
        &self,
        endpoint: &ExchangeEndpoint,
        request: &ExchangeRequest,
    ) -> Result<AcceptedExchange, AttemptError>;
}

/// Reqwest exchange with operating system and bundled TLS roots.
pub struct HttpExchange(Client);

/// The verified HTTP client could not be initialized.
#[derive(Debug, Error)]
#[error("[mokly-cli/connect] could not initialize the exchange HTTP client")]
pub struct ClientError;

impl HttpExchange {
    /// Make a client whose deadline covers the request and full answer read.
    pub fn new(timeout: Duration) -> Result<Self, ClientError> {
        let roots = webpki_root_certs::TLS_SERVER_ROOT_CERTS
            .iter()
            .map(|certificate| Certificate::from_der(certificate.as_ref()))
            .collect::<Result<Vec<_>, _>>();
        let Ok(roots) = roots else {
            return Err(ClientError);
        };
        match Client::builder()
            .tls_certs_merge(roots)
            .redirect(redirect::Policy::none())
            .retry(retry::never())
            .referer(false)
            .timeout(timeout)
            .build()
        {
            Ok(client) => Ok(Self(client)),
            Err(_) => Err(ClientError),
        }
    }
}

#[async_trait]
impl Exchange for HttpExchange {
    async fn attempt(
        &self,
        endpoint: &ExchangeEndpoint,
        request: &ExchangeRequest,
    ) -> Result<AcceptedExchange, AttemptError> {
        if request.validate().is_err() {
            return Err(AttemptError::Refused(ExchangeFailure::InvalidRequest));
        }
        let Ok(body) = serde_json::to_vec(request) else {
            return Err(AttemptError::Refused(ExchangeFailure::InvalidRequest));
        };
        let response = self
            .0
            .post(endpoint.as_url().clone())
            .header(CONTENT_TYPE, "application/json")
            .body(body)
            .send()
            .await;
        let Ok(response) = response else {
            return Err(AttemptError::Retry(None));
        };
        match response.status().as_u16() {
            200 => answer(response, endpoint).await,
            426 => Err(AttemptError::Refused(ExchangeFailure::UnsupportedVersion)),
            429 if let Some(wait) = retry_after(&response) => Err(AttemptError::Retry(Some(wait))),
            503 => Err(AttemptError::Retry(retry_after(&response))),
            500 | 502 | 504 => Err(AttemptError::Retry(None)),
            status => Err(AttemptError::Refused(ExchangeFailure::Status(status))),
        }
    }
}

fn retry_after(response: &Response) -> Option<Duration> {
    let value = response.headers().get(RETRY_AFTER)?.to_str().ok()?;
    if !value.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let seconds = value.parse().ok()?;
    (seconds > 0).then(|| Duration::from_secs(seconds))
}

async fn answer(
    mut response: Response,
    endpoint: &ExchangeEndpoint,
) -> Result<AcceptedExchange, AttemptError> {
    let invalid = AttemptError::Refused(ExchangeFailure::InvalidAnswer);
    if response
        .content_length()
        .is_some_and(|size| size > ANSWER_BYTES as u64)
    {
        return Err(invalid);
    }
    let mut body = Vec::new();
    loop {
        match response.chunk().await {
            Ok(Some(chunk)) if chunk.len() <= ANSWER_BYTES - body.len() => {
                body.extend_from_slice(&chunk)
            }
            Ok(None) => break,
            Err(error) if error.is_timeout() => {
                return Err(AttemptError::Refused(ExchangeFailure::AnswerTimedOut));
            }
            _ => return Err(invalid),
        }
    }
    match ExchangeAnswer::parse(&body, endpoint) {
        Ok(accepted) => Ok(accepted),
        Err(_) => Err(invalid),
    }
}
