//! Shared allowance for tests that start a Mokly Cloud server process.

use std::process::Command;
use std::time::Duration;

/// The maximum time a test waits for a cloud server process to answer.
pub const SERVER_START_ALLOWANCE: Duration = Duration::from_secs(60);

/// The environment variable that carries [`SERVER_START_ALLOWANCE`] to a child process.
pub const SERVER_START_ALLOWANCE_ENV: &str = "MKC_TEST_START_ALLOWANCE_SECONDS";

/// Passes the shared server start allowance to a child command.
pub fn pass_server_start_allowance(command: &mut Command) -> &mut Command {
    command.env(
        SERVER_START_ALLOWANCE_ENV,
        SERVER_START_ALLOWANCE.as_secs_f64().to_string(),
    )
}
