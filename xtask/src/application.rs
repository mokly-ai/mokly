//! Trait-backed application dispatch and executor selection.

use std::path::PathBuf;
use std::sync::Arc;

use crate::artifacts::Artifacts;
use crate::check::native_scope::TestScope;
use crate::check::request::CheckRequest;
use crate::check::runner::CheckRunner;
use crate::check::tasks::Task;
use crate::cli::Command;
use crate::error::Result;
use crate::policy::runner::PolicyChecks;
use crate::remote::gate::Gate;
use crate::remote::plan::commands;
use crate::rust_file_length::RustFileLengthAuditor;

/// Side-effecting xtask application boundary.
pub(crate) trait Xtask: Send + Sync {
    /// Dispatch a parsed repository task.
    fn run(&self, command: Command) -> Result<()>;
}

/// Application dependencies created by the CLI composition root.
pub(crate) struct Application {
    /// Shared repository file and artifact policy dispatcher.
    pub(crate) policy: Arc<dyn PolicyChecks>,
    /// Native and shared-type artifact builder.
    pub(crate) artifacts: Arc<dyn Artifacts>,
    /// Executor selection and dispatch for the local and remote gates.
    pub(crate) gate: Gate,
    /// Local gate dispatcher.
    pub(crate) check_runner: Arc<dyn CheckRunner + Send + Sync>,
    /// Rust length audit.
    pub(crate) rust_file_length_auditor: Arc<dyn RustFileLengthAuditor + Send + Sync>,
    /// Workspace path.
    pub(crate) workspace: PathBuf,
}

impl Xtask for Application {
    fn run(&self, command: Command) -> Result<()> {
        match command {
            Command::Policy(command) => self.policy.run(command),
            Command::MoklyFixtures { check } => {
                self.check_runner.task(Task::MoklyFixtures { check })
            }
            Command::EmailTemplates { check } => {
                self.check_runner.task(Task::EmailTemplates { check })
            }
            Command::RustTestShard {
                partition,
                no_fail_fast,
                native,
            } => {
                let scope = if native {
                    TestScope::Native
                } else {
                    TestScope::Complete
                };
                self.check_runner
                    .rust_test_shard(partition, no_fail_fast, scope)
            }
            Command::BuildNative { fixture_target } => match fixture_target {
                Some(directory) => self.artifacts.build_fixture_native(&directory),
                None => self.artifacts.build_native(),
            },
            Command::GenerateTypes => self.artifacts.generate_types(),
            Command::CheckGeneratedTypes => self.artifacts.check_generated_types(),
            Command::Check {
                suite,
                shard,
                dependency_audit,
                executor,
            } => {
                let request = CheckRequest::new(suite, shard, dependency_audit)?;
                self.gate.check(
                    executor,
                    suite.is_some(),
                    &|| commands(request.dependency_audit()),
                    &|| self.check_runner.run(request),
                )
            }
            Command::Executor { executor } => self.gate.inspect(executor),
            Command::RustFileLengthLint { all: _ } => {
                self.rust_file_length_auditor.run(&self.workspace)
            }
            Command::SourceFileLengthLint { all } => self.check_runner.source_file_length(all),
        }
    }
}

#[cfg(test)]
#[path = "_tests_/application_tests.rs"]
mod application_tests;

#[cfg(test)]
#[path = "_tests_/fallback_tests.rs"]
mod fallback_tests;

#[cfg(test)]
#[path = "_tests_/artifact_dispatch_tests.rs"]
mod artifact_dispatch_tests;
