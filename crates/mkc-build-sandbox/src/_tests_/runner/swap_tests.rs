//! Swap command order and failure handling at the runner boundary.

use std::sync::{Arc, Mutex};

use mkc_build_interface::log::{BuildLogSink, BuildLogSinkMock, BuildStream};
use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
use sandbox_interface::{Error, ProcessStreamEvent, ProcessStreamOutcome};
use tracing::instrument::WithSubscriber;
use unimock::{MockFn, Unimock, matching};

use crate::command::REPO;

use super::fixtures::request;
use super::logging::Warnings;
use super::script::{Call, checkout, events, fallback, local_test, locks, swap, swap_cleanup};
use super::support::{Harness, accept_sandbox};

#[derive(Debug, PartialEq, Eq)]
enum LogEntry {
    StepStarted(BuildStep),
    Command(String),
}

#[tokio::test]
async fn swap_turns_on_after_the_install_step_starts_and_before_the_lockfile_probe() {
    let mut calls = checkout();
    calls.extend(swap());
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
            LogEntry::Command("$ sudo -n fallocate -l 4GiB /swapfile\n".into()),
            LogEntry::Command("$ sudo -n chmod 600 /swapfile\n".into()),
            LogEntry::Command("$ sudo -n mkswap /swapfile\n".into()),
            LogEntry::Command("$ sudo -n swapon /swapfile\n".into()),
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
async fn a_failed_swap_command_warns_cleans_up_and_the_build_completes() {
    for (case, failed_index, command, exit_code, process_events, cleanup) in [
        (
            "fallocate exits 1",
            0,
            "fallocate",
            "Some(1)",
            events(1, "", "fallocate could not allocate the swap file\n"),
            swap_cleanup(),
        ),
        (
            "swapon has no exit status",
            3,
            "swapon",
            "None",
            vec![
                ProcessStreamEvent::Exited {
                    exit_code: 0,
                    exited: false,
                },
                ProcessStreamEvent::Outcome(ProcessStreamOutcome::Completed),
            ],
            swap_cleanup().exit(1),
        ),
    ] {
        let mut swap_calls = swap();
        swap_calls.truncate(failed_index + 1);
        swap_calls[failed_index].events = process_events;
        let mut calls = checkout();
        calls.extend(swap_calls);
        calls.extend([cleanup, locks(), local_test(REPO), fallback()]);

        let harness = Harness::new(request(), calls);
        let warnings = Warnings::default();
        let outcome = harness.run().with_subscriber(warnings.clone()).await;
        assert!(
            matches!(outcome, BuildOutcome::Completed),
            "expected a completed build for {case}, got {outcome:?}"
        );
        warnings.assert_swap_failure(&harness.request, case, command, exit_code);
    }
}

#[tokio::test]
async fn a_swap_command_transport_failure_ends_the_attempt() {
    let mut fallocate = swap().remove(0);
    fallocate.error = Some(Error::internal_message("swap transport failed"));
    let mut cleanup = swap_cleanup();
    cleanup.error = Some(Error::internal_message("swap cleanup transport failed"));

    let request = request();
    let cleanup_case = "swap cleanup transport failure";
    let cleanup_warnings = Warnings::default();
    for (case, swap_calls, warnings) in [
        (
            "fallocate transport failure",
            vec![fallocate],
            Warnings::default(),
        ),
        (
            cleanup_case,
            vec![swap().remove(0).exit(1), cleanup],
            cleanup_warnings.clone(),
        ),
    ] {
        let mut calls = checkout();
        calls.extend(swap_calls);
        let outcome = Harness::new(request.clone(), calls)
            .run()
            .with_subscriber(warnings)
            .await;
        assert!(
            matches!(outcome, BuildOutcome::Infrastructure(_)),
            "expected infrastructure failure for {case}, got {outcome:?}"
        );
    }
    cleanup_warnings.assert_swap_failure(&request, cleanup_case, "fallocate", "Some(1)");
}
