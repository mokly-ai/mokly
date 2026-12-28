//! Integration coverage for the Connect command and its link.

#![cfg(unix)]
#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

#[path = "connect/attachment_tests.rs"]
mod attachment_tests;
#[path = "connect/checkout_tests.rs"]
mod checkout_tests;
#[path = "connect/claude.rs"]
mod claude;
#[path = "connect/claude_lookup_tests.rs"]
mod claude_lookup_tests;
#[path = "connect/doubles.rs"]
mod doubles;
#[path = "connect/exchange_proxy_tests.rs"]
mod exchange_proxy_tests;
#[path = "connect/exchange_tests.rs"]
mod exchange_tests;
#[path = "connect/failure_tests.rs"]
mod failure_tests;
#[path = "connect/gh.rs"]
mod gh;
#[path = "connect/gh_helper_tests.rs"]
mod gh_helper_tests;
#[path = "connect/gh_wrapper_tests.rs"]
mod gh_wrapper_tests;
#[path = "connect/host.rs"]
mod host;
#[path = "connect/http.rs"]
mod http;
#[path = "connect/lifecycle_fixture.rs"]
mod lifecycle_fixture;
#[path = "connect/lifecycle_tests.rs"]
mod lifecycle_tests;
#[cfg(target_os = "linux")]
#[path = "connect/lifeline_fixture.rs"]
mod lifeline_fixture;
#[cfg(target_os = "linux")]
#[path = "connect/lifeline_tests.rs"]
mod lifeline_tests;
#[cfg(target_os = "linux")]
#[path = "connect/linux_processes.rs"]
mod linux_processes;
#[path = "connect/mcp_entry_tests.rs"]
mod mcp_entry_tests;
#[path = "connect/native_dependency_tests.rs"]
mod native_dependency_tests;
#[path = "connect/origin_tests.rs"]
mod origin_tests;
#[path = "process_support/parallel.rs"]
mod parallel;
#[path = "connect/process_fixture.rs"]
mod process_fixture;
#[path = "connect/process_gh_warning_tests.rs"]
mod process_gh_warning_tests;
#[path = "connect/process_path.rs"]
mod process_path;
#[path = "connect/process_runner.rs"]
mod process_runner;
#[path = "connect/process_shutdown_tests.rs"]
mod process_shutdown_tests;
#[path = "connect/process_state_tests.rs"]
mod process_state_tests;
#[path = "connect/process_tests.rs"]
mod process_tests;
#[path = "connect/run_tests.rs"]
mod run_tests;
#[path = "connect/runner_backend.rs"]
mod runner_backend;
#[path = "connect/runner_config_tests.rs"]
mod runner_config_tests;
#[path = "connect/runner_fixture.rs"]
mod runner_fixture;
#[path = "connect/runner_restart_shutdown_tests.rs"]
mod runner_restart_shutdown_tests;
#[path = "connect/runner_shutdown_tests.rs"]
mod runner_shutdown_tests;
#[path = "connect/runner_supervision_tests.rs"]
mod runner_supervision_tests;
#[path = "connect/runner_tests.rs"]
mod runner_tests;
#[path = "connect/screen_tests.rs"]
mod screen_tests;
#[path = "connect/select_tests.rs"]
mod select_tests;
#[path = "connect/serve_double.rs"]
mod serve_double;
#[path = "connect/shutdown_tests.rs"]
mod shutdown_tests;
#[path = "connect/signal_fixture.rs"]
mod signal_fixture;
#[path = "connect/signal_tests.rs"]
mod signal_tests;
#[path = "connect/stderr_tests.rs"]
mod stderr_tests;
