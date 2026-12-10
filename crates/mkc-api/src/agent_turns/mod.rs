//! Login admission and transactional turn commands for agent sessions.

mod commands;
mod dispatch;
#[cfg(test)]
#[path = "_tests_/fixtures.rs"]
pub(crate) mod fixtures;
pub(crate) mod lifecycle;
pub(crate) mod login;
mod projection;
pub(crate) mod runtime;
pub(crate) mod service;
