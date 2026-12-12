//! Agent session HTTP integration tests with isolated Postgres schemas.

#![allow(clippy::expect_used, clippy::unwrap_used)]

mod access_tests;
mod admission_tests;
mod branch_list_tests;
mod branch_tests;
mod child_receipt_tests;
mod credit_support;
mod credit_tests;
mod file_diff_tests;
pub(crate) mod fixture_records;
mod fixture_starts;
mod keyed_fixtures;
mod log_tests;
mod minutes_tests;
mod name_tests;
mod pull_request_answer_tests;
mod pull_request_doubles;
mod pull_request_found_tests;
mod pull_request_github_tests;
mod pull_request_press;
mod pull_request_refusal_tests;
mod pull_request_support;
mod pull_request_tests;
mod runtime;
mod sandbox_limit_tests;
mod sandbox_record_tests;
mod sandbox_view_tests;
mod sandbox_worker_tests;
mod screen_grant_tests;
pub(crate) mod seed;
mod settings;
mod start_branch_tests;
pub(crate) mod support;
mod tab_tests;
mod title_tests;
mod turn_admission_tests;
mod turn_dispatch_tests;
mod turn_event_tests;
mod turn_receipt_support;
mod turn_receipt_tests;
mod turn_routes_tests;
mod turn_stop_support;
mod turn_stop_tests;
