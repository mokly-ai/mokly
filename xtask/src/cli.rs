//! CLI parsing and dependency composition.

use std::env::consts;
use std::fmt::Display;
use std::io::{self, Write};
use std::iter;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::result;
use std::sync::Arc;

use clap::{Parser, Subcommand};

use crate::application::{Application, Xtask};
use crate::artifacts::{DefaultArtifacts, SystemArtifactFiles};
use crate::check::request::{DependencyAudit, Shard, VerificationSuite};
use crate::check::runner::DefaultCheckRunner;
use crate::command::{CommandRunner, SystemCommandRunner};
use crate::error::{Error, Result};
use crate::executor::Executor;
use crate::policy::command::PolicyCommand;
use crate::policy::environment;
use crate::policy::runner::DefaultPolicyChecks;
use crate::remote::availability::{DefaultSelector, Selector};
use crate::remote::gate::dependencies;
use crate::remote::runner::DefaultRemoteRunner;
use crate::rust_file_length::{RustFileLengthAuditor, SystemRustFileLengthAuditor};

#[derive(Debug, Parser)]
#[command(name = "xtask", about = "Mokly repository automation")]
/// Parsed developer command.
pub(crate) struct Cli {
    /// Selected repository operation.
    #[command(subcommand)]
    command: Command,
}

#[derive(Debug, Subcommand)]
/// Repository task variants.
pub(crate) enum Command {
    /// File and generated-artifact policies.
    #[command(flatten)]
    Policy(PolicyCommand),
    /// Regenerate cloud contract fixtures from the built workspace packages.
    MoklyFixtures {
        /// Compare without changing committed fixtures.
        #[arg(long)]
        check: bool,
    },
    /// Generate committed cloud email templates.
    EmailTemplates {
        /// Compare without writing and run mutation tests.
        #[arg(long)]
        check: bool,
    },
    /// Build and install the host native binary.
    BuildNative,
    /// Write TypeScript declarations from mokly-model.
    GenerateTypes,
    /// Compare generated TypeScript bytes without writing files.
    CheckGeneratedTypes,
    /// Run the full gate or one selected verification suite.
    Check {
        /// Run one partial verification suite.
        #[arg(long, value_enum)]
        suite: Option<VerificationSuite>,
        /// Select one partition of the repository, viewer, browser, native, cloud-mockups, or
        /// cloud-site suite.
        #[arg(long, value_name = "INDEX/TOTAL")]
        shard: Option<Shard>,
        /// Select the workspace audit policy for complete or repository checks.
        #[arg(long, value_enum)]
        dependency_audit: Option<DependencyAudit>,
        /// Select auto, local or explicit remote execution.
        #[arg(long, value_enum)]
        executor: Option<Executor>,
    },
    /// Run the Mokly Rust test units of one weighted test shard with nextest.
    RustTestShard {
        /// Select one of the test shards, after the leading checks shards.
        #[arg(long, value_name = "INDEX/TOTAL")]
        partition: Shard,
        /// Report every failed test instead of stopping at the first.
        #[arg(long)]
        no_fail_fast: bool,
        /// Leave out the platform-neutral tests that the native suite skips.
        #[arg(long)]
        native: bool,
    },
    /// Print the available executor without warming boxes or running suites.
    Executor {
        /// Override the default automatic, local or remote mode.
        #[arg(long, value_enum)]
        executor: Option<Executor>,
    },
    /// Enforce the 300-line Rust source limit.
    RustFileLengthLint {
        /// Audit every Rust file; retained for workspace command compatibility.
        #[arg(long)]
        all: bool,
    },
    /// Enforce changed TypeScript/JavaScript and protocol Markdown limits.
    SourceFileLengthLint {
        /// Audit every scoped source/protocol file rather than changed files.
        #[arg(long)]
        all: bool,
    },
}

/// Parse arguments, compose real dependencies, and return a process exit code.
pub fn main() -> ExitCode {
    let workspace = match workspace_root() {
        Ok(workspace) => workspace,
        Err(error) => {
            let _ = writeln!(io::stderr().lock(), "{error}");
            return ExitCode::FAILURE;
        }
    };
    match application(workspace).run(Cli::parse().command) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            let _ = writeln!(io::stderr().lock(), "{error}");
            ExitCode::FAILURE
        }
    }
}

/// Run parsed commands with real adapters in a caller-supplied workspace.
/// The binary entry point retains its build-time workspace root.
pub fn run_at(workspace: PathBuf, arguments: &[&str]) -> result::Result<(), impl Display> {
    let cli = Cli::parse_from(iter::once("xtask").chain(arguments.iter().copied()));
    application(workspace).run(cli.command)
}

/// The Testbox workflow that warms the boxes of the public remote gate.
const TESTBOX_WORKFLOW: &str = "blacksmith-testbox.yml";

fn application(workspace: PathBuf) -> Arc<dyn Xtask> {
    let command_runner: Arc<dyn CommandRunner> = Arc::new(SystemCommandRunner);
    let rust_file_length_auditor: Arc<dyn RustFileLengthAuditor> =
        Arc::new(SystemRustFileLengthAuditor);
    let dependencies = dependencies(workspace.clone(), TESTBOX_WORKFLOW);
    let selector: Arc<dyn Selector + Send + Sync> = Arc::new(DefaultSelector {
        dependencies: dependencies.clone(),
    });
    Arc::new(Application {
        policy: Arc::new(DefaultPolicyChecks {
            environment: Arc::new(environment::SystemEnvironment {
                root: workspace.clone(),
                commands: command_runner.clone(),
            }),
        }),
        artifacts: Arc::new(DefaultArtifacts {
            workspace: workspace.clone(),
            os: consts::OS.to_owned(),
            architecture: consts::ARCH.to_owned(),
            commands: Arc::clone(&command_runner),
            files: Arc::new(SystemArtifactFiles),
        }),
        selector,
        check_runner: Arc::new(DefaultCheckRunner::new(
            command_runner,
            Arc::clone(&rust_file_length_auditor),
            workspace.clone(),
        )),
        rust_file_length_auditor,
        remote_runner: Arc::new(DefaultRemoteRunner {
            dependencies: dependencies.clone(),
        }),
        environment: Arc::clone(&dependencies.environment),
        reporter: Arc::clone(&dependencies.reporter),
        interrupt: Arc::clone(&dependencies.interrupt),
        workspace,
    })
}

/// Derive the checkout location from the manifest without ambient I/O.
fn workspace_root() -> Result<PathBuf> {
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR"));
    manifest
        .parent()
        .map(Path::to_path_buf)
        .ok_or(Error::WorkspaceRoot)
}

#[cfg(test)]
#[path = "_tests_/cli_tests.rs"]
mod cli_tests;
