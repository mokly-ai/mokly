//! Share the argument lists used to start and dispatch the runner helpers.

use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};
#[cfg(target_os = "linux")]
use std::process;

use runner_core::HelperCommands;

/// The hidden arguments of the `gh` helper. The real `gh` and the caller's
/// arguments follow them.
pub(super) const GH_ARGS: [&str; 3] = ["connect", "--runner-helper", "gh"];

/// Find one executable path for the MCP file and the runner helpers.
pub(super) fn launch_path(executable: &Path) -> PathBuf {
    #[cfg(target_os = "linux")]
    if executable.to_str().is_none() {
        return PathBuf::from(format!("/proc/{}/exe", process::id()));
    }
    executable.to_owned()
}

/// Commands registered with the runner and understood by the Mokly binary.
pub fn helper_commands(program: PathBuf) -> HelperCommands {
    HelperCommands::new(program)
        .with_mcp_args(["connect", "--runner-helper", "mcp"])
        .with_git_credential_args(["connect", "--runner-helper", "git-credential"])
}

/// One hidden Connect invocation used by an agent process.
#[derive(Debug, PartialEq, Eq)]
pub enum Helper<'a> {
    /// Handle the runner's MCP protocol on standard input and output.
    Mcp,
    /// Run the Git credential helper with the operation supplied by Git.
    GitCredential(&'a OsStr),
    /// Run the real `gh` with the caller's arguments and the turn's GitHub token.
    Gh {
        /// The real `gh` that the wrapper found when the run started.
        program: &'a OsStr,
        /// The caller's arguments, unchanged.
        arguments: &'a [OsString],
    },
}

impl<'a> Helper<'a> {
    /// Accept exactly the argument lists registered with the runner, and the
    /// `gh` helper with the real `gh` and any arguments after it.
    pub fn parse(arguments: &'a [OsString]) -> Option<Self> {
        let (program, arguments) = arguments.split_first()?;
        let commands = helper_commands(program.into());
        if after(arguments, commands.mcp_args()).is_some_and(<[OsString]>::is_empty) {
            return Some(Self::Mcp);
        }
        if let Some([operation]) = after(arguments, commands.git_credential_args()) {
            return Some(Self::GitCredential(operation));
        }
        match after(arguments, &GH_ARGS) {
            Some([program, arguments @ ..]) => Some(Self::Gh { program, arguments }),
            _ => None,
        }
    }
}

/// Return the arguments after `prefix`, or `None` when they do not start with it.
fn after<'a>(arguments: &'a [OsString], prefix: &[impl AsRef<OsStr>]) -> Option<&'a [OsString]> {
    let (head, tail) = (
        arguments.get(..prefix.len())?,
        arguments.get(prefix.len()..)?,
    );
    head.iter()
        .zip(prefix)
        .all(|(argument, word)| argument.as_os_str() == word.as_ref())
        .then_some(tail)
}

#[cfg(test)]
#[path = "_tests_/helpers_tests.rs"]
mod helpers_tests;
