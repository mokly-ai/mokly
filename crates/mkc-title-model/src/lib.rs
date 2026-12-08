//! Session title calls for Mokly Cloud: the title model contract, its adapter on Anthropic's
//! Messages API, and the text rules of a title.

#![warn(unreachable_pub)]

pub mod anthropic;
pub mod model;
pub mod text;

mod wire;

#[cfg(test)]
#[path = "_tests_/server.rs"]
mod server;
