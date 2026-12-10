//! The Mokly MCP server: list entries, render views and read build errors of
//! a running `mokly serve` over the MCP stdio transport.
//!
//! The crate builds on Unix only. On Windows it is empty.

#![cfg(unix)]
#![warn(unreachable_pub)]

use std::future::Future;
use std::pin::Pin;

pub mod browser;
mod cause;
pub mod serve;
pub mod server;
pub mod tools;

/// A boxed future that owns its inputs, so that a caller can spawn it.
pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;
