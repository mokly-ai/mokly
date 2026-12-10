//! Shared services for serving live screens from connected sandboxes.

#![warn(unreachable_pub)]

use std::error::Error;

use bytes::Bytes;
use http_body_util::combinators::UnsyncBoxBody;

pub mod access;
pub mod access_error;
pub mod capability;
pub mod error;
pub mod replica_client;
pub mod screen_failure;
pub mod screen_request;
pub mod wire;

/// Error from a streamed screen body.
pub type BodyError = Box<dyn Error + Send + Sync>;

/// Streaming HTTP body compatible with the link channel's body.
pub type LinkBody = UnsyncBoxBody<Bytes, BodyError>;

#[cfg(test)]
#[path = "_tests_/support.rs"]
mod test_support;
