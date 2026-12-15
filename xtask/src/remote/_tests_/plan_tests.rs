//! Public cloud worker coverage, caller command validation, and the embedded CI
//! shard totals.

use std::num::NonZeroU8;

use crate::check::request::{DependencyAudit, VerificationSuite};
use crate::remote::error::Error;
use crate::remote::plan::plan_support::ci_shard_totals;
use crate::remote::plan::{RunCommand, ShardTotals, commands, commands_for};

/// Literal totals that differ from each other and from the CI file.
fn totals(viewer: u8, browser: u8) -> ShardTotals {
    ShardTotals {
        viewer: NonZeroU8::new(viewer).unwrap(),
        browser: NonZeroU8::new(browser).unwrap(),
    }
}

#[test]
fn public_cloud_workers_cover_each_public_cloud_suite_once() {
    let commands = commands_for(totals(2, 5), DependencyAudit::Baseline);
    let mut actual = commands
        .iter()
        .filter_map(|command| {
            command
                .shell_command("sha256:abc")
                .split_once(" --suites ")
                .map(|(_, args)| args.split_whitespace().next().unwrap().to_owned())
        })
        .flat_map(|suites| suites.split(',').map(str::to_owned).collect::<Vec<_>>())
        .collect::<Vec<_>>();
    actual.sort();
    let mut expected = VerificationSuite::CLOUD
        .into_iter()
        .map(VerificationSuite::as_str)
        .collect::<Vec<_>>();
    expected.sort();
    assert_eq!(actual, expected);
    let crates = commands
        .iter()
        .find(|command| command.name == "cloud-crates")
        .unwrap();
    assert_eq!(
        crates.shell_command("sha256:abc"),
        "node scripts/verification/refresh-source-mtimes.mjs && node xtask/scripts/testbox-cloud.mjs --expect sha256:abc --suites toolchain-pins,cloud-crates,cloud-openapi,cloud-openapi-lint"
    );
}

#[test]
fn a_caller_command_rejects_values_that_need_shell_quotes() {
    let command = RunCommand::new(
        "caller-suite-1-of-4",
        "caller/scripts/worker.mjs",
        &["--suites", "caller-suite", "--shard", "1/4"],
    )
    .unwrap();
    assert_eq!(command.name(), "caller-suite-1-of-4");
    assert_eq!(
        command.shell_command("sha256:abc"),
        "node scripts/verification/refresh-source-mtimes.mjs && node caller/scripts/worker.mjs --expect sha256:abc --suites caller-suite --shard 1/4"
    );
    for (name, script, argument) in [
        ("Cloud", "worker.mjs", "--suites"),
        ("cloud/../run", "worker.mjs", "--suites"),
        ("", "worker.mjs", "--suites"),
        ("cloud", "worker.mjs; rm -rf .", "--suites"),
        ("cloud", "worker.mjs", "$(id)"),
        ("cloud", "worker.mjs", ""),
    ] {
        assert!(
            matches!(
                RunCommand::new(name, script, &[argument]),
                Err(Error::InvalidCommand { .. })
            ),
            "{name} {script} {argument}"
        );
    }
}

#[test]
fn single_viewer_and_browser_shards_still_pass_one_of_one() {
    let commands = commands_for(totals(1, 1), DependencyAudit::Baseline);
    let actual = commands
        .iter()
        .filter(|command| command.report)
        .map(|command| (command.name.as_str(), command.shell_command("sha256:abc")))
        .collect::<Vec<_>>();
    assert_eq!(
        actual,
        [
            (
                "viewer-1-of-1",
                "node scripts/verification/refresh-source-mtimes.mjs && node scripts/verification/testbox-suite.mjs --expect sha256:abc --suite viewer --shard 1/1".to_owned()
            ),
            (
                "browser-1-of-1",
                "node scripts/verification/refresh-source-mtimes.mjs && node scripts/verification/testbox-suite.mjs --expect sha256:abc --suite browser --shard 1/1".to_owned()
            ),
        ]
    );
    assert_eq!(commands.len(), 7);
}

#[test]
fn embedded_ci_shards_plan_one_command_per_viewer_and_browser_shard() {
    let expected = ci_shard_totals();
    let commands = commands(DependencyAudit::Baseline).unwrap();
    let names = |suite: &str| {
        commands
            .iter()
            .filter(|command| command.report && command.name.starts_with(suite))
            .map(|command| command.name.clone())
            .collect::<Vec<_>>()
    };
    let viewer = expected.viewer.get();
    let browser = expected.browser.get();
    assert_eq!(
        names("viewer-"),
        (1..=viewer)
            .map(|index| format!("viewer-{index}-of-{viewer}"))
            .collect::<Vec<_>>()
    );
    assert_eq!(
        names("browser-"),
        (1..=browser)
            .map(|index| format!("browser-{index}-of-{browser}"))
            .collect::<Vec<_>>()
    );
}

#[test]
fn invalid_ci_shard_totals_fail_with_the_shard_file_error() {
    for text in [
        "",
        r#"{"viewer": 0, "browser": 10}"#,
        r#"{"viewer": 2, "browser": 256}"#,
        r#"{"viewer": 2}"#,
        r#"{"viewer": 2, "browser": 10, "native": 1}"#,
    ] {
        let result = ShardTotals::parse(text);
        assert!(
            matches!(result, Err(Error::ShardTotals(_))),
            "{text}: {result:?}"
        );
    }
}
