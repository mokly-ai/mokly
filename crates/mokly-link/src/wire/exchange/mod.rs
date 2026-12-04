//! Request and answer documents for a Mokly Connect exchange.

mod answer;
mod fields;
mod request;
mod secrets;
mod semver;

pub use answer::{AnswerError, ExchangeAnswer};
pub use request::{ExchangeRequest, Platform, RequestError};
pub use secrets::{ConnectCode, LinkToken};

#[cfg(test)]
#[path = "_tests_/answer_tests.rs"]
mod answer_tests;

#[cfg(test)]
#[path = "_tests_/request_tests.rs"]
mod request_tests;
