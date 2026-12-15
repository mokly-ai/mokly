//! CLI parsing and validation for suite, shard, and dependency audit selection.

use std::path::PathBuf;
use std::sync::Arc;

use clap::Parser;
use unimock::{MockFn, Unimock, matching};

use crate::check::request::{CheckRequest, DependencyAudit, VerificationSuite};
use crate::check::runner::{CheckRunnerRunMock, CheckRunnerSourceFileLengthMock};
use crate::error::Error;
use crate::executor::{Decision, Executor, LocalReason};
use crate::remote::availability::SelectorSelectMock;
use crate::remote::contracts::{EnvironmentGetMock, ReporterExecutorMock};
use crate::remote::gate::Gate;
use crate::rust_file_length::RustFileLengthAuditorRunMock;

use super::{Application, Cli, Command, Xtask};

#[test]
fn parses_every_verification_suite() {
    for suite in ["repository", "viewer", "browser", "native"]
        .into_iter()
        .chain(VerificationSuite::CLOUD.map(VerificationSuite::as_str))
    {
        let cli =
            Cli::try_parse_from(["xtask", "check", "--suite", suite]).expect("known suite parses");
        let Command::Check {
            suite: parsed,
            shard,
            dependency_audit,
            ..
        } = cli.command
        else {
            panic!("check command expected");
        };
        assert_eq!(parsed.map(VerificationSuite::as_str), Some(suite));
        assert!(shard.is_none());
        assert!(dependency_audit.is_none());
    }
}

#[test]
fn parses_standalone_generated_type_check() {
    let parsed = Cli::try_parse_from(["xtask", "check-generated-types"]).unwrap();
    assert!(matches!(parsed.command, Command::CheckGeneratedTypes));
}

#[test]
fn executor_command_accepts_the_same_mode_flag() {
    for mode in ["auto", "local", "remote"] {
        let parsed = Cli::try_parse_from(["xtask", "executor", "--executor", mode]).unwrap();
        assert!(matches!(parsed.command, Command::Executor { .. }));
    }
    assert!(Cli::try_parse_from(["xtask", "executor", "--executor", "invalid"]).is_err());
}

#[test]
fn rejects_unknown_suite_and_missing_or_invalid_shard_values() {
    for args in [
        vec!["xtask", "check", "--suite", "unknown"],
        vec!["xtask", "check", "--suite", "browser", "--shard"],
        vec!["xtask", "check", "--suite", "browser", "--shard", "0/4"],
        vec![
            "xtask",
            "check",
            "--suite",
            "browser",
            "--shard",
            "1/9007199254740992",
        ],
    ] {
        assert!(Cli::try_parse_from(args).is_err());
    }
}

#[test]
fn parses_source_file_length_lint_with_and_without_all() {
    for (arguments, expected) in [
        (vec!["xtask", "source-file-length-lint"], false),
        (vec!["xtask", "source-file-length-lint", "--all"], true),
    ] {
        let parsed = Cli::try_parse_from(arguments).expect("length command parses");
        assert!(matches!(parsed.command, Command::SourceFileLengthLint { all } if all == expected));
    }
}

#[test]
fn application_dispatches_source_length_and_complete_check() {
    let root = PathBuf::from("/workspace");
    let checks = Arc::new(Unimock::new((
        CheckRunnerSourceFileLengthMock
            .next_call(matching!((all) if *all))
            .returns(Ok(())),
        CheckRunnerRunMock
            .next_call(
                matching!((request) if request == &CheckRequest::new(None, None, None).unwrap()),
            )
            .returns(Ok(())),
    )));
    let app = Application {
        policy: Arc::new(Unimock::new(())),
        artifacts: Arc::new(Unimock::new(())),
        gate: Gate::with_mocks(
            Arc::new(Unimock::new(
                SelectorSelectMock
                    .next_call(matching!(Executor::Auto))
                    .answers(&|_, _| Ok(Decision::Local(LocalReason::NoKey))),
            )),
            Arc::new(Unimock::new(())),
            Arc::new(Unimock::new(
                EnvironmentGetMock.each_call(matching!(_)).returns(None),
            )),
            Arc::new(Unimock::new(
                ReporterExecutorMock.each_call(matching!(_)).returns(()),
            )),
            Arc::new(Unimock::new(())),
        ),
        check_runner: checks,
        rust_file_length_auditor: Arc::new(Unimock::new(
            RustFileLengthAuditorRunMock
                .next_call(matching!((workspace) if workspace.to_str() == Some("/workspace")))
                .returns(Ok(())),
        )),
        workspace: root,
    };
    app.run(Command::SourceFileLengthLint { all: true })
        .unwrap();
    app.run(Command::Check {
        suite: None,
        shard: None,
        dependency_audit: None,
        executor: None,
    })
    .unwrap();
    app.run(Command::RustFileLengthLint { all: false }).unwrap();
}

#[test]
fn parses_dependency_audit_values_and_keeps_omission_optional() {
    for (value, expected) in [
        ("baseline", DependencyAudit::Baseline),
        ("strict", DependencyAudit::Strict),
    ] {
        let cli = Cli::try_parse_from(["xtask", "check", "--dependency-audit", value])
            .expect("known audit mode parses");
        assert!(matches!(
            cli.command,
            Command::Check { dependency_audit: Some(mode), .. } if mode == expected
        ));
    }
    let cli = Cli::try_parse_from(["xtask", "check"]).expect("default check parses");
    assert!(matches!(
        cli.command,
        Command::Check {
            dependency_audit: None,
            ..
        }
    ));
    for args in [
        vec!["xtask", "check", "--dependency-audit"],
        vec!["xtask", "check", "--dependency-audit", "unknown"],
    ] {
        assert!(Cli::try_parse_from(args).is_err());
    }
}

#[test]
fn application_dispatches_both_dependency_audit_modes() {
    for suite in [None, Some(VerificationSuite::Repository)] {
        for mode in [DependencyAudit::Baseline, DependencyAudit::Strict] {
            let expected = CheckRequest::new(suite, None, Some(mode)).unwrap();
            let app = local_application(
                Arc::new(Unimock::new(
                    CheckRunnerRunMock
                        .next_call(&|matching| {
                            matching.func(move |request, _| request == &expected);
                        })
                        .returns(Ok(())),
                )),
                suite.is_none(),
            );
            app.run(Command::Check {
                suite,
                shard: None,
                dependency_audit: Some(mode),
                executor: None,
            })
            .expect("valid mode is forwarded");
        }
    }
}

#[test]
fn application_rejects_explicit_audit_modes_before_running_checks() {
    let unused = || Arc::new(Unimock::new(()));
    let app = Application {
        policy: Arc::new(Unimock::new(())),
        artifacts: Arc::new(Unimock::new(())),
        gate: Gate::with_mocks(unused(), unused(), unused(), unused(), unused()),
        check_runner: unused(),
        rust_file_length_auditor: unused(),
        workspace: PathBuf::from("/workspace"),
    };
    for suite in [VerificationSuite::Viewer, VerificationSuite::Native] {
        for mode in ["baseline", "strict"] {
            let cli = Cli::try_parse_from([
                "xtask",
                "check",
                "--suite",
                suite.as_str(),
                "--dependency-audit",
                mode,
            ])
            .expect("mode and suite parse before validation");
            assert!(matches!(
                app.run(cli.command),
                Err(Error::UnsupportedDependencyAudit { suite: rejected }) if rejected == suite
            ));
        }
    }
}

/// Build an application whose automatic executor always selects the local gate.
fn local_application(check_runner: Arc<Unimock>, complete: bool) -> Application {
    Application {
        policy: Arc::new(Unimock::new(())),
        artifacts: Arc::new(Unimock::new(())),
        gate: Gate::with_mocks(
            Arc::new(if complete {
                Unimock::new(
                    SelectorSelectMock
                        .next_call(matching!(Executor::Auto))
                        .answers(&|_, _| Ok(Decision::Local(LocalReason::NoKey))),
                )
            } else {
                Unimock::new(())
            }),
            Arc::new(Unimock::new(())),
            Arc::new(Unimock::new(
                EnvironmentGetMock.each_call(matching!(_)).returns(None),
            )),
            Arc::new(Unimock::new(
                ReporterExecutorMock.each_call(matching!(_)).returns(()),
            )),
            Arc::new(Unimock::new(())),
        ),
        check_runner,
        rust_file_length_auditor: Arc::new(Unimock::new(())),
        workspace: PathBuf::from("/workspace"),
    }
}
