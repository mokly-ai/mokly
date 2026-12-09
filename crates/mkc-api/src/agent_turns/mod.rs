//! Login admission and transactional turn commands for agent sessions.

mod commands;
#[cfg(test)]
#[path = "_tests_/fixtures.rs"]
pub(crate) mod fixtures;
pub(crate) mod lifecycle;
pub(crate) mod login;
pub(crate) mod service;
