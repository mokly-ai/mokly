//! The public app, crate, and policy suites and the workspace-only fixture
//! producer.

use crate::command::CommandSpec;

use super::commands::commands_for;
use super::request::{DependencyAudit, VerificationSuite};

fn displays(suite: VerificationSuite) -> Vec<String> {
    commands_for(suite, None, DependencyAudit::Baseline)
        .iter()
        .map(CommandSpec::display)
        .collect()
}

#[test]
fn app_suite_runs_the_logic_tests_and_the_web_export_without_a_database() {
    assert_eq!(
        displays(VerificationSuite::CloudApp),
        [
            "node xtask/scripts/strict-command.mjs npm run build",
            "node xtask/scripts/strict-command.mjs npm run test:logic --workspace \"@mokly-cloud/app\"",
            "node xtask/scripts/strict-command.mjs npm run build:web --workspace \"@mokly-cloud/app\"",
        ]
    );
}

#[test]
fn fixture_suite_builds_workspace_mokly_before_the_drift_check_and_dogfood() {
    assert_eq!(
        displays(VerificationSuite::CloudFixtures),
        [
            "node xtask/scripts/strict-command.mjs npm run build",
            "node xtask/scripts/strict-command.mjs node xtask/scripts/mokly-fixtures.mjs --check",
            "node xtask/scripts/strict-command.mjs cargo test --locked -p mkc-mokly-contract --test dogfood",
        ]
    );
}

#[test]
fn cloud_crates_lints_tests_and_doc_tests_every_public_crate() {
    let crates = "--locked -p mkc-api-contract -p mkc-domain -p mkc-email-templates -p mkc-live-interface -p mkc-mokly-contract -p mkc-upload-memory -p mkc-upload-memory-interface";
    assert_eq!(
        displays(VerificationSuite::CloudCrates),
        [
            "node xtask/scripts/require-nextest.mjs".to_owned(),
            format!("cargo clippy {crates} --all-targets -- -D warnings"),
            format!("cargo nextest run {crates}"),
            format!("cargo test {crates} --doc"),
        ]
        .map(|command| format!("node xtask/scripts/strict-command.mjs {command}"))
    );
}

#[test]
fn pin_and_reason_suites_run_the_public_policies() {
    assert_eq!(
        displays(VerificationSuite::ToolchainPins),
        ["node xtask/scripts/strict-command.mjs cargo xtask toolchain-pins"]
    );
    assert_eq!(
        displays(VerificationSuite::CloudOpenapiLint),
        ["node xtask/scripts/strict-command.mjs cargo xtask openapi-lint"]
    );
}
