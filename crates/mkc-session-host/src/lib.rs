//! Shared services for serving live screens from connected sandboxes.

#![warn(unreachable_pub)]

pub mod access;
pub mod access_error;
pub mod capability;
pub mod error;
pub mod replica_client;
pub mod screen_failure;
pub mod screen_request;
pub mod wire;

#[cfg(test)]
#[path = "_tests_/support.rs"]
mod test_support;
