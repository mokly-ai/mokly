//! Real Postgres tests of the sandbox worker, with a mocked provider, mocked connect codes and
//! mocked GitHub tokens, on Tokio's paused clock.

#![allow(clippy::expect_used, clippy::unwrap_used)]

mod support;

mod claim_tests;
mod failure_tests;
mod idle_tests;
mod lost_tests;
mod meter_tests;
mod reconciler_tests;
mod reentry_tests;
mod refusal_tests;
mod renewal_tests;
mod resume_tests;
mod retry_tests;
mod start_tests;
