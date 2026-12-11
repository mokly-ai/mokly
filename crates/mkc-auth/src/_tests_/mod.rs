//! Authentication tests with no real IO dependencies.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod api_key_tests;
mod credential_failure_tests;
mod desktop_grant_failure_tests;
mod desktop_grant_tests;
mod failure_fixture;
mod link_failure_tests;
mod links_tests;
mod origin_tests;
mod preview_account_tests;
mod preview_tests;
mod preview_verifier_tests;
mod session_failure_tests;
mod sessions_tests;
mod support;
mod transaction_tests;
