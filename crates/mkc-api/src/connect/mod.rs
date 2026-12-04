//! One-use codes and transactional link grants for branch sandboxes.
//!
//! Unsupported link versions and refused codes have service errors without REST reasons.
//! `exchangeConnectCode` returns the deferred response.
//! Direct callers use `ConnectService::exchange`.

mod admission;
mod credentials;
pub mod error;
mod exchange;
mod grammar;
pub(crate) mod input;
mod locations;
pub mod service;
mod transaction;
pub mod views;

#[cfg(test)]
#[path = "_tests_/contract_tests.rs"]
mod contract_tests;

#[cfg(test)]
#[path = "_tests_/input_tests.rs"]
mod input_tests;
