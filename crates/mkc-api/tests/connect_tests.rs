//! Direct ConnectService exchanges against isolated Postgres schemas.

#![allow(clippy::unwrap_used)]

#[path = "connect/admission_tests.rs"]
mod admission_tests;
#[path = "connect/exchange_tests.rs"]
mod exchange_tests;
#[path = "connect/fixture.rs"]
mod fixture;
#[path = "connect/listener/mod.rs"]
mod listener_tests;
#[path = "connect/refusal_tests.rs"]
mod refusal_tests;
#[path = "connect/rollback_tests.rs"]
mod rollback_tests;
