//! REST inputs, views, and transactional operations for agent logins.

pub(crate) mod credential;
pub(crate) mod input;
pub(crate) mod service;
pub(crate) mod views;

#[cfg(test)]
#[path = "_tests_/mod.rs"]
pub(crate) mod tests;
