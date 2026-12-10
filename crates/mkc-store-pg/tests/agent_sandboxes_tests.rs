//! Real Postgres branch sandbox records, their jobs and passes, and their intervals.

#![allow(clippy::expect_used, clippy::unwrap_used)]

#[path = "agent_sandboxes/support.rs"]
mod support;

#[path = "agent_sandboxes/activity_tests.rs"]
mod activity_tests;

#[path = "agent_sandboxes/receipt_projection_tests.rs"]
mod receipt_projection_tests;

#[path = "agent_sandboxes/commands_tests.rs"]
mod commands_tests;

#[path = "agent_sandboxes/intervals_tests.rs"]
mod intervals_tests;

#[path = "agent_sandboxes/jobs_tests.rs"]
mod jobs_tests;

#[path = "agent_sandboxes/passes_tests.rs"]
mod passes_tests;

#[path = "agent_sandboxes/records_tests.rs"]
mod records_tests;

#[path = "agent_sandboxes/turn_messages_tests.rs"]
mod turn_messages_tests;
