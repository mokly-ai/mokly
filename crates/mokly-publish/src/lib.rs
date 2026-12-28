//! Immutable publication snapshots and the Mokly upload exchange v1.

#![warn(unreachable_pub)]

pub mod accounting;
mod archive;
mod blob_body;
pub mod checkout;
pub mod completion;
pub mod error;
pub mod exchange;
pub mod hints;
pub mod http;
pub mod identity;
pub mod jumps;
pub mod plan;
pub mod redaction;
mod retry;
pub mod runtime;
pub mod settings;
pub mod snapshot;
mod status;
pub mod targets;

#[cfg(test)]
#[path = "_tests_/mod.rs"]
mod tests;
