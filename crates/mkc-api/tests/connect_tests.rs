//! Connect exchanges and sockets against isolated Postgres schemas.

#![allow(clippy::unwrap_used)]

#[path = "connect/admission_tests.rs"]
mod admission_tests;
#[path = "connect/application_fixture.rs"]
mod application_fixture;
#[path = "connect/exchange_http_tests.rs"]
mod exchange_http_tests;
#[path = "connect/exchange_tests.rs"]
mod exchange_tests;
#[path = "connect/expiry_lock_tests.rs"]
mod expiry_lock_tests;
#[path = "connect/fixture.rs"]
mod fixture;
#[path = "connect/link_http_tests.rs"]
mod link_http_tests;
#[path = "connect/listener/mod.rs"]
mod listener_tests;
#[path = "connect/machine_fixture.rs"]
mod machine_fixture;
#[path = "connect/record_fixture.rs"]
mod record_fixture;
#[path = "connect/refusal_tests.rs"]
mod refusal_tests;
#[path = "connect/rollback_tests.rs"]
mod rollback_tests;
