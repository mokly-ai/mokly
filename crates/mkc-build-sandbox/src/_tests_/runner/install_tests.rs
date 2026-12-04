//! Lockfile precedence, supported managers and Yarn generation selection.

use std::sync::{Arc, Mutex};

use mkc_build_interface::input::ConfigPath;
use mkc_build_interface::log::{BuildLogSink, BuildLogSinkMock, BuildStream};
use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
use unimock::{MockFn, Unimock, matching};

use crate::command::REPO;

use super::fixtures::request;
use super::script::{Call, checkout, fallback, fallback_for, local_test, locks};
use super::support::{Harness, accept_sandbox};

#[derive(Debug, PartialEq, Eq)]
enum LogEntry {
    StepStarted(BuildStep),
    Command(String),
}

#[tokio::test]
async fn install_starts_with_the_lockfile_probe() {
    let mut calls = checkout();
    calls.extend([
        locks().output("package-lock.json\0"),
        Call::new(
            BuildStep::Install,
            "npm",
            &["ci", "--no-audit", "--no-fund"],
            REPO,
        ),
        local_test(REPO),
        fallback(),
    ]);
    let entries = Arc::new(Mutex::new(Vec::new()));
    let steps = entries.clone();
    let commands = entries.clone();
    let sink: Arc<dyn BuildLogSink> = Arc::new(Unimock::new((
        accept_sandbox(),
        BuildLogSinkMock::step_started
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _, step| {
                steps.lock().unwrap().push(LogEntry::StepStarted(step));
                Ok(())
            })),
        BuildLogSinkMock::write
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, chunk| {
                if chunk.stream == BuildStream::System && chunk.bytes.starts_with(b"$ ") {
                    let line = String::from_utf8(chunk.bytes).unwrap();
                    commands.lock().unwrap().push(LogEntry::Command(line));
                }
                Ok(())
            })),
    )));
    let outcome = Harness::with_sink(request(), calls, Some(sink)).run().await;
    assert!(matches!(outcome, BuildOutcome::Completed), "{outcome:?}");

    let entries = entries.lock().unwrap();
    let install_start = entries
        .iter()
        .position(|entry| entry == &LogEntry::StepStarted(BuildStep::Install))
        .expect("the sink did not record the install step start");
    let publish_start = entries
        .iter()
        .position(|entry| entry == &LogEntry::StepStarted(BuildStep::Publish))
        .expect("the sink did not record the publish step start");
    assert_eq!(
        &entries[install_start..=publish_start],
        &[
            LogEntry::StepStarted(BuildStep::Install),
            LogEntry::Command(
                "$ git ls-files -z -- pnpm-lock.yaml yarn.lock package-lock.json \
                 npm-shrinkwrap.json bun.lock bun.lockb\n"
                    .into(),
            ),
            LogEntry::Command("$ npm ci --no-audit --no-fund\n".into()),
            LogEntry::StepStarted(BuildStep::Publish),
        ],
        "install commands recorded between install and publish step starts"
    );
}

#[tokio::test]
async fn every_supported_lockfile_runs_the_exact_install() {
    for (tracked, program, argv, yarn) in [
        (
            "pnpm-lock.yaml\0yarn.lock\0package-lock.json\0bun.lock\0",
            "corepack",
            vec!["pnpm", "install", "--frozen-lockfile"],
            None,
        ),
        (
            "yarn.lock\0package-lock.json\0",
            "corepack",
            vec!["yarn", "install", "--frozen-lockfile", "--non-interactive"],
            Some("1.22.22\n"),
        ),
        (
            "yarn.lock\0",
            "corepack",
            vec!["yarn", "install", "--immutable"],
            Some("4.10.0\n"),
        ),
        (
            "package-lock.json\0",
            "npm",
            vec!["ci", "--no-audit", "--no-fund"],
            None,
        ),
        (
            "npm-shrinkwrap.json\0",
            "npm",
            vec!["ci", "--no-audit", "--no-fund"],
            None,
        ),
    ] {
        let mut calls = checkout();
        calls.push(locks().output(tracked));
        if let Some(version) = yarn {
            calls.push(
                Call::new(BuildStep::Install, "corepack", &["yarn", "--version"], REPO)
                    .output(version),
            );
        }
        calls.extend([
            Call::new(BuildStep::Install, program, &argv, REPO),
            local_test(REPO),
            fallback(),
        ]);
        assert!(matches!(
            Harness::new(request(), calls).run().await,
            BuildOutcome::Completed
        ));
    }
}

#[tokio::test]
async fn nearest_tracked_lockfile_wins_and_stops_cli_search_at_install_directory() {
    let mut request = request();
    request.config_path = ConfigPath::new("ghs_examples/catalogue/mokly.config.json").unwrap();
    let mut calls = checkout();
    calls.push(
        Call::new(
            BuildStep::Install,
            "git",
            &[
                "ls-files",
                "-z",
                "--",
                "ghs_examples/catalogue/pnpm-lock.yaml",
                "ghs_examples/catalogue/yarn.lock",
                "ghs_examples/catalogue/package-lock.json",
                "ghs_examples/catalogue/npm-shrinkwrap.json",
                "ghs_examples/catalogue/bun.lock",
                "ghs_examples/catalogue/bun.lockb",
                "ghs_examples/pnpm-lock.yaml",
                "ghs_examples/yarn.lock",
                "ghs_examples/package-lock.json",
                "ghs_examples/npm-shrinkwrap.json",
                "ghs_examples/bun.lock",
                "ghs_examples/bun.lockb",
                "pnpm-lock.yaml",
                "yarn.lock",
                "package-lock.json",
                "npm-shrinkwrap.json",
                "bun.lock",
                "bun.lockb",
            ],
            REPO,
        )
        .output("ghs_examples/package-lock.json\0pnpm-lock.yaml\0"),
    );
    calls.extend([
        Call::new(
            BuildStep::Install,
            "npm",
            &["ci", "--no-audit", "--no-fund"],
            "/workspace/repo/ghs_examples",
        ),
        local_test("/workspace/repo/ghs_examples/catalogue"),
        local_test("/workspace/repo/ghs_examples"),
        fallback_for(request.config_path.as_str(), None),
    ]);
    assert!(matches!(
        Harness::new(request, calls).run().await,
        BuildOutcome::Completed
    ));
}

#[tokio::test]
async fn bun_only_fails_but_a_supported_lockfile_in_the_same_directory_wins() {
    for file in ["bun.lock\0", "bun.lockb\0"] {
        let mut calls = checkout();
        calls.push(locks().output(file));
        assert!(matches!(
            Harness::new(request(), calls).run().await,
            BuildOutcome::UnsupportedLockfile
        ));
    }
    let mut calls = checkout();
    calls.extend([
        locks().output("bun.lock\0package-lock.json\0"),
        Call::new(
            BuildStep::Install,
            "npm",
            &["ci", "--no-audit", "--no-fund"],
            REPO,
        ),
        local_test(REPO),
        fallback(),
    ]);
    assert!(matches!(
        Harness::new(request(), calls).run().await,
        BuildOutcome::Completed
    ));
}

#[tokio::test]
async fn install_and_yarn_probe_failures_stop_the_step() {
    for failure in ["lockfile", "version", "install"] {
        let mut calls = checkout();
        calls.push(if failure == "lockfile" {
            locks().exit(9)
        } else {
            locks().output("yarn.lock\0")
        });
        if failure != "lockfile" {
            calls.push(if failure == "version" {
                Call::new(BuildStep::Install, "corepack", &["yarn", "--version"], REPO).exit(9)
            } else {
                Call::new(BuildStep::Install, "corepack", &["yarn", "--version"], REPO)
                    .output("2.4.0\n")
            });
            if failure == "install" {
                calls.push(
                    Call::new(
                        BuildStep::Install,
                        "corepack",
                        &["yarn", "install", "--immutable"],
                        REPO,
                    )
                    .exit(9),
                );
            }
        }
        assert!(matches!(
            Harness::new(request(), calls).run().await,
            BuildOutcome::StepFailed {
                step: BuildStep::Install,
                exit_code: Some(9),
                cli_error: None
            }
        ));
    }
}

#[tokio::test]
async fn unparseable_yarn_version_is_infrastructure_failure() {
    let mut calls = checkout();
    calls.extend([
        locks().output("yarn.lock\0"),
        Call::new(BuildStep::Install, "corepack", &["yarn", "--version"], REPO)
            .output("unknown version\n"),
    ]);
    assert!(matches!(
        Harness::new(request(), calls).run().await,
        BuildOutcome::Infrastructure(_)
    ));
}
