//! Hosted CI contracts and negative workflow fixtures.

use std::fs;

use super::support::repository;
use super::workflow_contract::{Violation, validate};

#[test]
fn ci_pins_tools_checks_pull_requests_and_has_an_unconditional_aggregate() {
    let text = fs::read_to_string(repository().join(".github/workflows/ci.yml")).unwrap();
    assert_eq!(validate(&text), []);
    for (from, to, violation) in [
        (
            "${{ always() }}",
            "${{ success() }}",
            Violation::RequiredGate,
        ),
        ("fetch-depth: 0", "fetch-depth: 1", Violation::Toolchains),
        ("contents: read", "contents: write", Violation::Permissions),
        ("pull_request:", "issue_comment:", Violation::Trigger),
        (
            "cargo xtask check --suite \"$XTASK_COMMAND\"",
            "cargo check",
            Violation::CheckCommand,
        ),
        (
            "cancel-in-progress: true",
            "cancel-in-progress: false",
            Violation::Concurrency,
        ),
        (
            "actions/checkout@df4cb1c069e1874edd31b4311f1884172cec0e10",
            "actions/checkout@main",
            Violation::ActionPin,
        ),
        (
            "      actions: read\n",
            "      actions: write\n",
            Violation::JobPermissions,
        ),
        (
            "run: npm ci || npm ci\n",
            "run: npm ci --workspace ${{ github.event.pull_request.head.ref }}\n",
            Violation::ShellInterpolation,
        ),
        (
            "GITHUB_TOKEN: ${{ github.token }}",
            "GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN || github.token }}",
            Violation::SecretName,
        ),
    ] {
        assert!(validate(&text.replace(from, to)).contains(&violation));
    }
}

#[test]
fn npm_cache_uses_the_workspace_lockfile() {
    let text = fs::read_to_string(repository().join(".github/workflows/ci.yml")).unwrap();
    assert!(!validate(&text).contains(&Violation::NpmCachePath));
    for broken in [
        text.replace(
            "hashFiles('package-lock.json')",
            "hashFiles('missing-lock.json')",
        ),
        text.replace("actions/cache/restore@", "actions/cache@"),
    ] {
        assert!(validate(&broken).contains(&Violation::NpmCachePath));
    }
}

#[test]
fn ci_runs_the_cloud_frontend_suites_through_the_check_runner() {
    let ci = fs::read_to_string(repository().join(".github/workflows/ci.yml")).unwrap();
    assert!(ci.contains("cargo xtask check --suite \"$XTASK_COMMAND\""));
    for command in ["cloud-app", "cloud-mockups", "cloud-site"] {
        assert!(ci.contains(&format!("command: {command}")));
    }
}
