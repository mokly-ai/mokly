//! Run the real `gh` of an agent process with the GitHub token of its turn.
//!
//! The `gh` wrapper of the run folder starts this helper for each call. The
//! helper asks the runner for the token of the current turn, then replaces
//! itself with the real `gh`, so that the exit status, the standard streams
//! and the signals of `gh` reach the caller unchanged.

use std::ffi::{OsStr, OsString};
use std::io;
use std::os::unix::process::CommandExt;
use std::process::Command;

use mokly_platform::huge_pages;
use runner_core::git_credentials::socket;
use runner_core::protocol::sensitive::SensitiveString;
use thiserror::Error;
use tokio::runtime::Runtime;

/// The GitHub login variables of `gh`. The helper removes each of them, so that
/// `gh` acts only with the token of the turn.
const GITHUB_LOGINS: [&str; 4] = [
    "GH_TOKEN",
    "GITHUB_TOKEN",
    "GH_ENTERPRISE_TOKEN",
    "GITHUB_ENTERPRISE_TOKEN",
];

/// Why the `gh` helper could not become the real `gh`.
#[derive(Debug, Error)]
pub enum GhHelperError {
    /// The real `gh` could not start.
    #[error("[mokly-cli/connect] gh could not start: {source}")]
    Start {
        /// The error of the operating system.
        source: io::Error,
    },
}

/// Ask the runner for the GitHub token of the current turn, then replace this
/// process with the real `gh` and the caller's arguments.
///
/// Outside a turn the runner gives no token, and `gh` runs with none. The
/// function returns only when the real `gh` cannot start. The token stays in
/// this process only until the real `gh` replaces it.
pub fn run(runtime: &Runtime, program: &OsStr, arguments: &[OsString]) -> GhHelperError {
    let token = runtime.block_on(socket::request_from_environment());
    let source = command(program, arguments, token.as_ref()).exec();
    GhHelperError::Start { source }
}

/// Build the start of the real `gh` with the caller's arguments unchanged.
///
/// It removes each GitHub login variable. It sets `GH_TOKEN` only to a token
/// that is not empty and holds only visible ASCII, as the Git credential
/// helper of the runner does. A Linux huge-page flag that Mokly set does not
/// reach `gh`.
fn command(program: &OsStr, arguments: &[OsString], token: Option<&SensitiveString>) -> Command {
    let mut command = Command::new(program);
    command.args(arguments);
    for name in GITHUB_LOGINS {
        command.env_remove(name);
    }
    if let Some(token) = token.filter(|token| visible(token.expose())) {
        command.env("GH_TOKEN", token.expose());
    }
    huge_pages::keep_host_setting(&mut command);
    command
}

/// Whether a token is not empty and holds only visible ASCII.
fn visible(token: &str) -> bool {
    !token.is_empty() && token.bytes().all(|byte| byte.is_ascii_graphic())
}

#[cfg(test)]
#[path = "_tests_/gh_helper_tests.rs"]
mod gh_helper_tests;
