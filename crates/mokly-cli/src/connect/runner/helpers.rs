//! Share the argument lists used to start and dispatch the runner helpers.

use std::path::{Path, PathBuf};
#[cfg(target_os = "linux")]
use std::process;

use runner_core::HelperCommands;

/// Find one executable path for the MCP file and both runner helpers.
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
    GitCredential(&'a str),
}

impl<'a> Helper<'a> {
    /// Accept exactly the argument lists registered with the runner.
    pub fn parse(arguments: &'a [String]) -> Option<Self> {
        let (program, arguments) = arguments.split_first()?;
        let commands = helper_commands(program.into());
        if arguments == commands.mcp_args() {
            return Some(Self::Mcp);
        }
        match arguments.strip_prefix(commands.git_credential_args()) {
            Some([operation]) => Some(Self::GitCredential(operation)),
            _ => None,
        }
    }
}

#[cfg(test)]
#[path = "_tests_/helpers_tests.rs"]
mod helpers_tests;
