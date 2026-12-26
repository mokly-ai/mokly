//! Injected subprocess boundary used by repository tasks and by the private
//! task runner.

use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::{env, io, iter};

use crate::child_environment::{GIT_REPOSITORY_VARIABLES, SECRET_VARIABLES};
use crate::error::{Error, Result};

mod capture;
mod concurrent;

/// One deterministic subprocess invocation.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CommandSpec {
    program: String,
    args: Vec<String>,
    cwd: Option<PathBuf>,
    input: Option<String>,
    environment: Vec<(String, Option<String>)>,
    keep_going: bool,
    retry_once: bool,
}

impl CommandSpec {
    /// Create a command for one executable.
    pub fn new(program: impl Into<String>) -> Self {
        Self {
            program: program.into(),
            args: Vec::new(),
            cwd: None,
            input: None,
            environment: Vec::new(),
            keep_going: false,
            retry_once: false,
        }
    }

    /// Append command arguments.
    pub fn args(mut self, args: impl IntoIterator<Item = impl Into<String>>) -> Self {
        self.args.extend(args.into_iter().map(Into::into));
        self
    }

    /// Set the working directory for one repository subprocess.
    pub fn in_directory(mut self, directory: impl Into<PathBuf>) -> Self {
        self.cwd = Some(directory.into());
        self
    }

    /// Execute this command through the strict suite output validator, which
    /// fails a successful run that reports skipped, ignored, pending, or todo
    /// tests.
    pub fn reject_skips(mut self) -> Self {
        let mut args = vec!["xtask/scripts/strict-command.mjs".to_owned(), self.program];
        args.extend(self.args);
        self.program = "node".to_owned();
        self.args = args;
        self
    }

    /// Append the commands as one JSON plan argument, for a wrapper script
    /// that runs them in order, such as the isolated test database of the
    /// private suites. Each entry keeps its program, its arguments, and its
    /// environment changes; the wrapper sets its own working directory.
    pub fn with_plan(self, commands: Vec<Self>) -> Self {
        let plan: Vec<_> = commands
            .into_iter()
            .map(|command| {
                serde_json::json!({
                    "program": command.program,
                    "args": command.args,
                    "environment": command.environment,
                })
            })
            .collect();
        self.args([serde_json::Value::from(plan).to_string()])
    }

    /// Supply standard input for a captured generator command.
    pub(crate) fn with_input(mut self, input: String) -> Self {
        self.input = Some(input);
        self
    }

    /// Set or remove an environment value for this child alone.
    pub fn with_environment(mut self, name: &str, value: Option<&str>) -> Self {
        self.environment
            .push((name.to_owned(), value.map(str::to_owned)));
        self
    }

    /// Let the later commands of a suite run after this command fails. The
    /// suite still fails with this command's error.
    pub(crate) fn keep_going(mut self) -> Self {
        self.keep_going = true;
        self
    }

    /// Whether the later commands of a suite run after this command fails.
    pub(crate) fn keeps_going(&self) -> bool {
        self.keep_going
    }

    /// Let a suite run this command once more after it fails. Only a command
    /// that downloads dependencies gets this, never a build or a test.
    pub(crate) fn retry_once(mut self) -> Self {
        self.retry_once = true;
        self
    }

    /// Whether a suite runs this command once more after it fails.
    pub(crate) fn retries_once(&self) -> bool {
        self.retry_once
    }

    /// Inspect the working directory without changing the display command.
    pub fn working_directory(&self) -> Option<&Path> {
        self.cwd.as_deref()
    }

    /// Format the command for developer-facing output.
    pub fn display(&self) -> String {
        iter::once(self.program.as_str())
            .chain(self.args.iter().map(String::as_str))
            .map(shell_quote)
            .collect::<Vec<_>>()
            .join(" ")
    }
}

/// Runs subprocesses for an xtask operation.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = [CommandRunnerRunMock, CommandRunnerOutputMock, CommandRunnerRunConcurrentlyMock]))]
pub trait CommandRunner: Send + Sync {
    /// Run a command and require a successful status.
    fn run(&self, spec: &CommandSpec) -> Result<()>;
    /// Capture successful stdout and preserve both streams on failure.
    fn output(&self, spec: &CommandSpec) -> Result<String>;
    /// Run the lanes at the same time and each lane's commands in order.
    /// Each command's output prints as one block when it ends. A lane stops at
    /// its first failure, and the first failure in lane order is the result.
    fn run_concurrently(&self, lanes: &[Vec<CommandSpec>]) -> Result<()>;
}

/// Operating-system subprocess implementation.
pub struct SystemCommandRunner;

impl CommandRunner for SystemCommandRunner {
    fn output(&self, spec: &CommandSpec) -> Result<String> {
        capture::output(spec)
    }

    fn run_concurrently(&self, lanes: &[Vec<CommandSpec>]) -> Result<()> {
        let out = Mutex::new(io::stderr());
        concurrent::run_lanes(lanes, &concurrent::buffered, &out)
    }

    fn run(&self, spec: &CommandSpec) -> Result<()> {
        eprintln!("$ {}", spec.display());
        let mut command = build_command(spec);
        let status = match command.status() {
            Ok(status) => status,
            Err(source) => {
                return Err(Error::CommandStart {
                    command: spec.display(),
                    source,
                });
            }
        };
        if !status.success() {
            return Err(Error::CommandFailed {
                command: spec.display(),
                status: status.code().map_or_else(
                    || "terminated by signal".to_owned(),
                    |code| code.to_string(),
                ),
            });
        }
        Ok(())
    }
}

/// Configure a subprocess without starting it or reading ambient state.
fn build_command(spec: &CommandSpec) -> Command {
    let mut command = Command::new(program_for_platform(&spec.program, env::consts::OS));
    command.args(spec.args.iter().map(OsStr::new));
    if let Some(directory) = spec.working_directory() {
        command.current_dir(directory);
    }
    for name in GIT_REPOSITORY_VARIABLES {
        command.env_remove(name);
    }
    for name in SECRET_VARIABLES {
        command.env_remove(name);
    }
    for (name, value) in &spec.environment {
        match value {
            Some(value) => command.env(name, value),
            None => command.env_remove(name),
        };
    }
    command
}

/// Select installed Node command shims without changing arguments or explicit paths.
pub(crate) fn program_for_platform<'a>(program: &'a str, os: &str) -> &'a str {
    match (os, program) {
        ("windows", "npm") => "npm.cmd",
        ("windows", "npx") => "npx.cmd",
        ("windows", "corepack") => "corepack.cmd",
        ("windows", "pnpm") => "pnpm.cmd",
        ("windows", "pnpx") => "pnpx.cmd",
        ("windows", "yarn") => "yarn.cmd",
        ("windows", "yarnpkg") => "yarnpkg.cmd",
        _ => program,
    }
}

fn shell_quote(value: &str) -> String {
    if value
        .chars()
        .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '-' | '_' | '/' | '.' | ':' | '='))
    {
        value.to_owned()
    } else {
        format!("{value:?}")
    }
}

#[cfg(test)]
#[path = "../_tests_/command_tests.rs"]
mod command_tests;

#[cfg(test)]
#[path = "../_tests_/command_environment_tests.rs"]
mod command_environment_tests;
