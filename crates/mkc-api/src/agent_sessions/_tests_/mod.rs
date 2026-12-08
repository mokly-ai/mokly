//! Agent session HTTP integration tests with isolated Postgres schemas.

#![allow(clippy::expect_used, clippy::unwrap_used)]

mod access_tests;
mod admission_tests;
mod branch_tests;
mod log_tests;
mod minutes_tests;
mod name_tests;
mod runtime;
pub(crate) mod seed;
mod settings;
mod start_branch_tests;
pub(crate) mod support;
mod tab_tests;
mod title_tests;
