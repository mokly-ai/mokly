//! One-use codes and transactional link grants for branch sandboxes.
//!
//! The exchange grants a sandbox link in return for a valid connect code.

mod admission;
mod credentials;
mod dispatch;
pub mod error;
mod exchange;
mod grammar;
pub(crate) mod input;
pub mod link;
mod locations;
pub mod service;
pub mod views;

#[cfg(test)]
#[path = "_tests_/contract_tests.rs"]
mod contract_tests;

#[cfg(test)]
#[path = "_tests_/input_tests.rs"]
mod input_tests;
