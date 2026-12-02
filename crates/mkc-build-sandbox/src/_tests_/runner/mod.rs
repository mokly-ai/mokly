//! Complete runner tests with only mocked side-effect boundaries.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod budget_tests;
mod checkout_tests;
mod fixtures;
mod install_tests;
mod invalid_output_tests;
mod lifecycle_tests;
mod logging;
mod output_limits_tests;
mod output_tests;
mod publish_conflict_tests;
mod publish_deadline_tests;
mod publish_detach_tests;
mod publish_launch_tests;
mod publish_ownership_tests;
mod publish_poll_tests;
mod publish_progress_tests;
mod publish_script;
mod publish_stall_tests;
mod publish_tests;
mod publish_truncation_tests;
mod resume_support;
mod resume_tests;
mod script;
mod security_tests;
mod support;
