//! One title call: a model names a session from its first message.

use std::result;

use internal_error::InternalError;
use thiserror::Error;

/// The answer of one title call.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Answer {
    /// A title that follows the title rules of [`answer_title`](crate::text::answer_title).
    Title(String),
    /// The model refused, with the refusal category when the answer names one.
    Refusal(Option<String>),
}

/// A failed title call. The failures that a later try can survive say so.
#[derive(Debug, Error, internal_error::ErrorContract)]
pub enum Error {
    /// The call passed its time limit.
    #[error("[mkc-title-model/model] timeout")]
    Timeout,
    /// The connection failed before a complete answer.
    #[error("[mkc-title-model/model] connection failed: {0:?}")]
    Connection(InternalError),
    /// The API answered with a status other than success.
    #[error("[mkc-title-model/model] HTTP {status}")]
    Status {
        /// The HTTP status code.
        status: u16,
        /// The seconds of the answer's `retry-after` header, when it holds a number.
        retry_after: Option<u64>,
    },
    /// The answer held no line with text.
    #[error("[mkc-title-model/model] empty answer")]
    Empty,
    /// Any other failure, such as an answer that does not decode.
    #[error("[mkc-title-model/model] internal: {0:?}")]
    Internal(#[from] InternalError),
}

/// Title call result.
pub type Result<T> = result::Result<T, Error>;

impl Error {
    /// Whether a later try can succeed: after a timeout, a connection failure, an empty
    /// answer, or HTTP 408, 409, 429 and 500 to 599.
    pub fn can_retry(&self) -> bool {
        match self {
            Self::Timeout | Self::Connection(_) | Self::Empty => true,
            Self::Status { status, .. } => matches!(status, 408 | 409 | 429 | 500..=599),
            Self::Internal(_) => false,
        }
    }

    /// The seconds that the answer asked the caller to wait before the next try.
    pub fn retry_after(&self) -> Option<u64> {
        match self {
            Self::Status { retry_after, .. } => *retry_after,
            _ => None,
        }
    }
}

/// A model that names sessions. Blocking: call it from a blocking worker, never from an
/// async reactor.
#[unimock::unimock(api = TitleModelMock)]
pub trait TitleModel: Send + Sync {
    /// Ask the model once for a title of a session's first message.
    fn title(&self, message: &str) -> Result<Answer>;
}
