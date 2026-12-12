//! Run the real `gh` of an agent process with the GitHub token of its turn.
//!
//! The `gh` wrapper of the run folder starts this helper for each call. The
//! helper asks the runner for the token of the current turn, then replaces
//! itself with the real `gh`, so that the exit status, the standard streams
//! and the signals of `gh` reach the caller unchanged. When the turn gives no
//! token, `gh` gets a value that is no credential, so a saved login is never
//! the credential of a call.

use std::ffi::{OsStr, OsString};
use std::io;
use std::os::unix::process::CommandExt;
use std::process::Command;

use mokly_platform::huge_pages;
use runner_core::git_credentials::socket;
use runner_core::protocol::sensitive::SensitiveString;
use thiserror::Error;
use tokio::runtime::Runtime;

/// The value that `gh` gets in place of each GitHub token that the turn does
/// not give. It is no credential, so GitHub refuses it.
///
/// `gh` takes the credential of a call from `GH_TOKEN` for github.com, each
/// `*.ghe.com` host and `github.localhost`, and from `GH_ENTERPRISE_TOKEN` for
/// each other host, before any saved login. So with this value no saved login
/// is the credential of a call, each call that needs GitHub fails, and
/// `gh auth login` saves no login. The value must not be empty, because `gh`
/// reads an empty variable as unset.
pub const NO_GITHUB_TOKEN: &str = "mokly-no-github-token";

/// The GitHub login variables that `gh` reads only after `GH_TOKEN` and
/// `GH_ENTERPRISE_TOKEN`. The helper removes them, so that no inherited login
/// reaches `gh` or a program that `gh` starts.
const INHERITED_LOGINS: [&str; 2] = ["GITHUB_TOKEN", "GITHUB_ENTERPRISE_TOKEN"];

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
/// Outside a turn the runner gives no token, and `gh` gets [`NO_GITHUB_TOKEN`]
/// in its place. The function returns only when the real `gh` cannot start.
/// The token stays in this process only until the real `gh` replaces it.
pub fn run(runtime: &Runtime, program: &OsStr, arguments: &[OsString]) -> GhHelperError {
    let token = runtime.block_on(socket::request_from_environment());
    let source = command(program, arguments, token.as_ref()).exec();
    GhHelperError::Start { source }
}

/// Build the start of the real `gh` with the caller's arguments unchanged.
///
/// `GH_TOKEN` gets the token of the turn when it is not empty and holds only
/// visible ASCII, as the Git credential helper of the runner requires, and
/// else [`NO_GITHUB_TOKEN`]. `GH_ENTERPRISE_TOKEN` always gets
/// [`NO_GITHUB_TOKEN`]. So neither an inherited login nor a saved login is
/// the credential of a call. The other GitHub login variables are removed. A
/// Linux huge-page flag that Mokly set does not reach `gh`.
fn command(program: &OsStr, arguments: &[OsString], token: Option<&SensitiveString>) -> Command {
    let mut command = Command::new(program);
    command.args(arguments);
    for name in INHERITED_LOGINS {
        command.env_remove(name);
    }
    let token = token
        .map(SensitiveString::expose)
        .filter(|token| visible(token));
    command
        .env("GH_TOKEN", token.unwrap_or(NO_GITHUB_TOKEN))
        .env("GH_ENTERPRISE_TOKEN", NO_GITHUB_TOKEN);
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
