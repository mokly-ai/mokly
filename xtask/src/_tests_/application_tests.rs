//! Executor selection and signal failures over injected boundaries.

use std::path::PathBuf;
use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::application::{Application, Xtask};
use crate::check::request::{CheckRequest, DependencyAudit, VerificationSuite};
use crate::check::runner::CheckRunnerRunMock;
use crate::cli::Command;
use crate::error::Error;
use crate::executor::{Decision, Executor, LocalReason, resolve_executor};
use crate::remote::availability::SelectorSelectMock;
use crate::remote::contracts::{EnvironmentGetMock, InterruptArmMock, ReporterExecutorMock};
use crate::remote::error;
use crate::remote::gate::Gate;
use crate::remote::runner::RemoteRunnerRunMock;

fn application(
    environment: Option<&str>,
    suite: Option<VerificationSuite>,
    remote: bool,
    flag: Option<Executor>,
) -> Application {
    let mode = resolve_executor(flag, environment).unwrap();
    let unused = Arc::new(Unimock::new(()));
    let check_runner = Arc::new(if remote {
        Unimock::new(())
    } else {
        Unimock::new(
            CheckRunnerRunMock
                .next_call(matching!(_))
                .answers_arc(Arc::new(move |_, request| {
                    assert_eq!(request, CheckRequest::new(suite, None, None).unwrap());
                    Ok(())
                })),
        )
    });
    let remote_runner = Arc::new(if remote {
        Unimock::new(
            RemoteRunnerRunMock
                .next_call(matching!((plan) if plan[0].shell_command("sha256:x").ends_with("--dependency-audit baseline")))
                .answers(&|_, _| Ok(())),
        )
    } else {
        Unimock::new(())
    });
    let interrupt = Arc::new(if remote {
        Unimock::new(InterruptArmMock.next_call(matching!()).answers(&|_| Ok(())))
    } else {
        Unimock::new(())
    });
    let gate = Gate::with_mocks(
        Arc::new(if suite.is_none() && mode != Executor::Local {
            Unimock::new(
                SelectorSelectMock
                    .next_call(matching!(_))
                    .answers_arc(Arc::new(move |_, actual| {
                        assert_eq!(actual, mode);
                        Ok(if remote {
                            Decision::Remote
                        } else {
                            Decision::Local(LocalReason::NoKey)
                        })
                    })),
            )
        } else {
            Unimock::new(())
        }),
        remote_runner,
        Arc::new(Unimock::new(
            EnvironmentGetMock
                .next_call(matching!("MOKLY_CHECK_EXECUTOR"))
                .returns(environment.map(str::to_owned)),
        )),
        Arc::new(Unimock::new(
            ReporterExecutorMock
                .next_call(matching!(_))
                .answers_arc(Arc::new(move |_, message| {
                    assert!(message.starts_with(if remote { "remote:" } else { "local:" }));
                })),
        )),
        interrupt,
    );
    Application {
        policy: Arc::new(Unimock::new(())),
        artifacts: Arc::new(Unimock::new(())),
        gate,
        check_runner,
        rust_file_length_auditor: unused,
        workspace: PathBuf::from("/workspace"),
    }
}

#[test]
fn auto_and_selected_suites_keep_local_behavior() {
    for (mode, suite) in [
        (None, None),
        (Some("auto"), None),
        (Some("local"), None),
        (None, Some(VerificationSuite::Viewer)),
    ] {
        application(mode, suite, false, None)
            .run(Command::Check {
                suite,
                shard: None,
                dependency_audit: None,
                executor: None,
            })
            .unwrap();
    }
}

#[test]
fn flags_override_environment_and_inherited_remote_runs_the_runner() {
    for (mode, flag, remote) in [
        (Some("invalid"), Some(Executor::Local), false),
        (Some("remote"), Some(Executor::Auto), false),
        (Some("local"), Some(Executor::Remote), true),
        (Some("remote"), None, true),
    ] {
        application(mode, None, remote, flag)
            .run(Command::Check {
                suite: None,
                shard: None,
                dependency_audit: None,
                executor: flag,
            })
            .unwrap();
    }
}

fn rejecting_application(gate: Gate) -> Application {
    let unused = Arc::new(Unimock::new(()));
    Application {
        policy: Arc::new(Unimock::new(())),
        artifacts: Arc::new(Unimock::new(())),
        gate,
        check_runner: unused.clone(),
        rust_file_length_auditor: unused,
        workspace: PathBuf::from("/workspace"),
    }
}

#[test]
fn remote_with_suite_and_invalid_environment_fail_before_any_work() {
    for (flag, variable, expected_suite) in [
        (Some(Executor::Remote), None, true),
        (None, Some("remote"), true),
        (None, Some("invalid"), false),
    ] {
        let environment = Arc::new(if flag.is_some() {
            Unimock::new(())
        } else {
            Unimock::new(
                EnvironmentGetMock
                    .next_call(matching!("MOKLY_CHECK_EXECUTOR"))
                    .returns(variable.map(str::to_owned)),
            )
        });
        let unused = Arc::new(Unimock::new(()));
        let app = rejecting_application(Gate::with_mocks(
            unused.clone(),
            unused.clone(),
            environment,
            unused.clone(),
            unused,
        ));
        let result = app.run(Command::Check {
            suite: Some(VerificationSuite::Viewer),
            shard: None,
            dependency_audit: None,
            executor: flag,
        });
        assert!(
            matches!(result,
                Err(Error::Remote { source: error::Error::SelectedSuite }) if expected_suite
            ) || matches!(result,
                Err(Error::Remote { source: error::Error::InvalidExecutor { .. } }) if !expected_suite
            )
        );
    }
}

#[test]
fn signal_registration_failure_cannot_start_remote_work() {
    let environment = Arc::new(Unimock::new(
        EnvironmentGetMock
            .next_call(matching!("MOKLY_CHECK_EXECUTOR"))
            .returns(Some("remote".into())),
    ));
    let interrupt = Arc::new(Unimock::new(
        InterruptArmMock.next_call(matching!()).answers(&|_| {
            Err(error::Error::Signal {
                source: ctrlc::Error::MultipleHandlers,
            })
        }),
    ));
    let selector = Arc::new(Unimock::new(
        SelectorSelectMock
            .next_call(matching!(Executor::Remote))
            .answers(&|_, _| Ok(Decision::Remote)),
    ));
    let unused = Arc::new(Unimock::new(()));
    let app = rejecting_application(Gate::with_mocks(
        selector,
        unused.clone(),
        environment,
        unused,
        interrupt,
    ));
    assert!(
        app.run(Command::Check {
            suite: None,
            shard: None,
            dependency_audit: None,
            executor: None
        })
        .is_err()
    );
}

#[test]
fn default_auto_runs_remote_when_selection_is_available() {
    application(None, None, true, None)
        .run(Command::Check {
            suite: None,
            shard: None,
            dependency_audit: None,
            executor: None,
        })
        .unwrap();
}

#[test]
fn strict_audit_mode_reaches_the_remote_runner() {
    let gate = Gate::with_mocks(
        Arc::new(Unimock::new(
            SelectorSelectMock
                .next_call(matching!(Executor::Auto))
                .answers(&|_, _| Ok(Decision::Remote)),
        )),
        Arc::new(Unimock::new(
            RemoteRunnerRunMock
                .next_call(matching!((plan) if plan[0].shell_command("sha256:x").ends_with("--dependency-audit strict")))
                .answers(&|_, _| Ok(())),
        )),
        Arc::new(Unimock::new(
            EnvironmentGetMock
                .next_call(matching!("MOKLY_CHECK_EXECUTOR"))
                .returns(None),
        )),
        Arc::new(Unimock::new(
            ReporterExecutorMock.next_call(matching!(_)).returns(()),
        )),
        Arc::new(Unimock::new(
            InterruptArmMock.next_call(matching!()).answers(&|_| Ok(())),
        )),
    );
    let app = rejecting_application(gate);
    app.run(Command::Check {
        suite: None,
        shard: None,
        dependency_audit: Some(DependencyAudit::Strict),
        executor: None,
    })
    .unwrap();
}
