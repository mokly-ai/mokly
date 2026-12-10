//! mkc-catalogue-server boundary.

#![warn(unreachable_pub)]

pub mod application;
mod cache;
mod cache_fill;
mod catalogue;
mod compression;
mod conditional;
mod delivery;
pub mod error;
mod frame_probe;
mod http;
mod lookup;
mod range;
mod response;
mod router;
mod routes;
mod session_http;
mod session_response;

#[cfg(test)]
#[path = "_tests_/support.rs"]
mod test_support;
