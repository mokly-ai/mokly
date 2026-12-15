//! The public cloud crates and the commands of their suite.

use crate::command::CommandSpec;

use super::steps::require_nextest;

/// The public `mkc-` crates, sorted by name: each `mkc-` crate folder that
/// holds at least one file that Git matches with a glob of
/// `scripts/split/public-paths.txt`. A unit test holds the list equal to those
/// folders. Every other `mkc-` crate is private, and the private task runner
/// checks it.
pub const PUBLIC_CLOUD_CRATES: [&str; 7] = [
    "mkc-api-contract",
    "mkc-domain",
    "mkc-email-templates",
    "mkc-live-interface",
    "mkc-mokly-contract",
    "mkc-upload-memory",
    "mkc-upload-memory-interface",
];

/// Lint, test, and doc-test the public cloud crates. `CI=1` keeps the tests
/// strict, as the cloud Rust suite does.
pub(super) fn crate_commands() -> Vec<CommandSpec> {
    let packages: Vec<String> = PUBLIC_CLOUD_CRATES
        .iter()
        .flat_map(|name| ["-p".to_owned(), (*name).to_owned()])
        .collect();
    let cargo = |operation: &[&str]| {
        CommandSpec::new("cargo")
            .args(operation.iter().copied())
            .args(["--locked"])
            .args(packages.iter().cloned())
    };
    vec![
        require_nextest(),
        cargo(&["clippy"]).args(["--all-targets", "--", "-D", "warnings"]),
        cargo(&["nextest", "run"]).with_environment("CI", Some("1")),
        cargo(&["test"])
            .args(["--doc"])
            .with_environment("CI", Some("1")),
    ]
}

#[cfg(test)]
#[path = "_tests_/cloud_crates_tests.rs"]
mod cloud_crates_tests;
