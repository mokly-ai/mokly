//! The executor choice of a complete check, shared by the public and the
//! private task runner: local, or remote on one Testbox per planned command.

use std::path::PathBuf;
use std::sync::Arc;

use crate::error::{Error, Result};
use crate::executor::{Decision, Executor, LocalReason, resolve_executor};
use crate::remote::availability::{DefaultSelector, Selector};
use crate::remote::clients::blacksmith::SystemBlacksmith;
use crate::remote::clients::github::SystemGithub;
use crate::remote::contracts::{
    Aggregate, Blacksmith, Clock, Dependencies, Environment, Fingerprint, Git, Github, Interrupt,
    Logs, Programs, Reporter,
};
use crate::remote::error;
use crate::remote::logs::SystemLogs;
use crate::remote::plan::RunCommand;
use crate::remote::process::{Process, SystemProcess};
use crate::remote::reporting::warning;
use crate::remote::runner::{DefaultRemoteRunner, Failure, RemoteRunner};
use crate::remote::runtime::{
    SystemClock, SystemEnvironment, SystemInterrupt, SystemProgramFiles, SystemPrograms,
    SystemReporter,
};
use crate::remote::scripts::SystemScripts;
use crate::remote::snapshot::contracts::Snapshot;
use crate::remote::snapshot::filesystem::SystemSnapshotFiles;
use crate::remote::snapshot::system::SystemSnapshot;

/// The executor choice and the remote runner of one task runner.
pub struct Gate {
    /// Ordered availability selector.
    selector: Arc<dyn Selector + Send + Sync>,
    /// Remote runner of a planned complete gate.
    remote_runner: Arc<dyn RemoteRunner + Send + Sync>,
    /// Environment boundary.
    environment: Arc<dyn Environment + Send + Sync>,
    /// Stable developer output.
    reporter: Arc<dyn Reporter + Send + Sync>,
    /// Interrupt registration boundary.
    interrupt: Arc<dyn Interrupt + Send + Sync>,
}

impl Gate {
    /// Compose the real adapters for a workspace. Remote runs warm each box
    /// with `workflow`, a Testbox workflow of the default branch.
    pub fn system(workspace: PathBuf, workflow: &'static str) -> Self {
        let dependencies = dependencies(workspace, workflow);
        Self {
            selector: Arc::new(DefaultSelector {
                dependencies: dependencies.clone(),
            }),
            remote_runner: Arc::new(DefaultRemoteRunner {
                dependencies: dependencies.clone(),
            }),
            environment: dependencies.environment,
            reporter: dependencies.reporter,
            interrupt: dependencies.interrupt,
        }
    }

    /// Report the available executor without warming a box or running a suite.
    pub(crate) fn inspect(&self, executor: Option<Executor>) -> Result<()> {
        let decision = remote(self.selector.select(self.mode(executor)?))?;
        self.reporter.decision(decision);
        Ok(())
    }

    /// Run a check with the executor that `executor` or `MOKLY_CHECK_EXECUTOR`
    /// selects. A selected suite and local mode run `local` at once. Otherwise
    /// the availability checks decide: remote runs the commands of `plan`, one
    /// on each box, and auto mode runs `local` when the remote preparation
    /// fails before any suite starts.
    pub fn check(
        &self,
        executor: Option<Executor>,
        selected: bool,
        plan: &dyn Fn() -> error::Result<Vec<RunCommand>>,
        local: &dyn Fn() -> Result<()>,
    ) -> Result<()> {
        if executor == Some(Executor::Remote) && selected {
            return Err(Error::Remote {
                source: error::Error::SelectedSuite,
            });
        }
        let mode = self.mode(executor)?;
        if mode == Executor::Remote && selected {
            return Err(Error::Remote {
                source: error::Error::SelectedSuite,
            });
        }
        if selected || mode == Executor::Local {
            let reason = if selected {
                LocalReason::Suite
            } else {
                LocalReason::Requested
            };
            return self.local(reason, local);
        }
        match remote(self.selector.select(mode))? {
            Decision::Local(reason) => self.local(reason, local),
            Decision::Remote => {
                remote(self.interrupt.arm())?;
                self.reporter.executor(&Decision::Remote.to_string());
                let outcome = match plan() {
                    Ok(plan) => self.remote_runner.run(&plan),
                    Err(source) => Err(Failure::Unavailable(source)),
                };
                match outcome {
                    Ok(()) => Ok(()),
                    Err(Failure::Unavailable(source)) if mode == Executor::Auto => {
                        self.interrupt.release();
                        if self.interrupt.requested() || matches!(source, error::Error::Cancelled) {
                            return Err(Error::Remote {
                                source: error::Error::Interrupted { cleanup: 0 },
                            });
                        }
                        self.reporter
                            .executor(&warning("remote preparation unavailable", &source));
                        self.local(LocalReason::Preparation, local)
                    }
                    Err(Failure::Unavailable(source) | Failure::Failed(source)) => {
                        Err(Error::Remote { source })
                    }
                }
            }
        }
    }

    fn mode(&self, executor: Option<Executor>) -> Result<Executor> {
        remote(resolve_executor(
            executor,
            self.environment.get("MOKLY_CHECK_EXECUTOR").as_deref(),
        ))
    }

    /// Announce and execute a local check.
    fn local(&self, reason: LocalReason, local: &dyn Fn() -> Result<()>) -> Result<()> {
        self.reporter.executor(&Decision::Local(reason).to_string());
        local()
    }
}

/// Promote the remote typed error without converting it to text.
fn remote<T>(result: error::Result<T>) -> Result<T> {
    match result {
        Ok(value) => Ok(value),
        Err(source) => Err(Error::Remote { source }),
    }
}

/// Construct every concrete remote collaborator for a workspace and the Testbox
/// workflow that warms its boxes.
fn dependencies(workspace: PathBuf, workflow: &'static str) -> Dependencies {
    let environment: Arc<dyn Environment + Send + Sync> = Arc::new(SystemEnvironment);
    let programs: Arc<dyn Programs + Send + Sync> = Arc::new(SystemPrograms {
        environment: Arc::clone(&environment),
        files: Arc::new(SystemProgramFiles),
    });
    let clock: Arc<dyn Clock + Send + Sync> = Arc::new(SystemClock);
    let interrupt: Arc<dyn Interrupt + Send + Sync> = Arc::new(SystemInterrupt::default());
    let logs: Arc<dyn Logs + Send + Sync> = Arc::new(SystemLogs {
        workspace: workspace.clone(),
    });
    let process: Arc<dyn Process + Send + Sync> = Arc::new(SystemProcess {
        interrupt: Arc::clone(&interrupt),
        clock: Arc::clone(&clock),
        logs: Arc::clone(&logs),
    });
    let scripts = Arc::new(SystemScripts {
        process: Arc::clone(&process),
        workspace: workspace.clone(),
    });
    let git: Arc<dyn Git + Send + Sync> = scripts.clone();
    let fingerprint: Arc<dyn Fingerprint + Send + Sync> = scripts.clone();
    let aggregate: Arc<dyn Aggregate + Send + Sync> = scripts;
    let blacksmith: Arc<dyn Blacksmith + Send + Sync> = Arc::new(SystemBlacksmith {
        process: Arc::clone(&process),
        workspace: workspace.clone(),
        workflow,
        home: environment.get("HOME").map(PathBuf::from),
    });
    let github: Arc<dyn Github + Send + Sync> = Arc::new(SystemGithub {
        process: process.clone(),
        workspace: workspace.clone(),
    });
    let reporter: Arc<dyn Reporter + Send + Sync> = Arc::new(SystemReporter);
    let snapshot: Arc<dyn Snapshot + Send + Sync> = Arc::new(SystemSnapshot {
        process,
        files: Arc::new(SystemSnapshotFiles),
        reporter: reporter.clone(),
        workspace: workspace.clone(),
    });
    Dependencies {
        environment,
        programs,
        clock,
        git,
        snapshot,
        blacksmith,
        github,
        fingerprint,
        aggregate,
        logs,
        interrupt,
        reporter,
        workspace,
    }
}

#[cfg(test)]
#[path = "_tests_/gate_support.rs"]
mod gate_support;
