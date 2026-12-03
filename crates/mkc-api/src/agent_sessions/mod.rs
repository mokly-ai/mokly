//! Agent session REST inputs, views, and transactional actions.

pub(crate) mod input;
mod reads;
pub(crate) mod service;
pub(crate) mod views;
mod writes;

#[cfg(test)]
#[path = "_tests_/mod.rs"]
mod tests;
