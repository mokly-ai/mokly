//! GitHub service regressions at identity, session, provider and query boundaries.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod acceptance_tests;
mod callback_tests;
mod candidate_tests;
mod config_detection_tests;
mod config_paths_tests;
mod flow_tests;
mod grant_capture_tests;
mod identity_tests;
mod installation_tests;
mod listing_tests;
mod reconciliation_tests;
mod support;
