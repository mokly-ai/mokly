//! Request and answer documents for a Mokly Connect exchange.

mod answer;
mod endpoint;
mod request;
mod secrets;

pub use answer::{AcceptedExchange, AnswerError, DialTarget, ExchangeAnswer};
pub use endpoint::{EndpointError, ExchangeEndpoint};
pub use request::{ExchangeRequest, Platform, RequestError};
pub use secrets::{ConnectCode, LinkToken};

#[cfg(test)]
#[path = "_tests_/answer_tests.rs"]
mod answer_tests;

#[cfg(test)]
#[path = "_tests_/request_tests.rs"]
mod request_tests;
