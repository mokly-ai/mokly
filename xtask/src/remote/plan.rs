//! Remote verification inventory: the command type of every plan, and the plan
//! of the public complete gate.

#[cfg(test)]
#[path = "_tests_/plan_tests.rs"]
mod plan_tests;

#[cfg(test)]
#[path = "_tests_/plan_support.rs"]
pub(super) mod plan_support;

use std::num::NonZeroU8;

use serde::Deserialize;

use crate::check::request::{DependencyAudit, VerificationSuite};
use crate::remote::error::{Error, Result};

/// The CI viewer and browser shard totals, shared with the hosted CI workflow.
const CI_SHARDS: &str = include_str!("../../../scripts/verification/ci-shards.json");

/// The box script of the Mokly suites, which produce the evidence reports.
const SUITE_SCRIPT: &str = "scripts/verification/testbox-suite.mjs";

/// The box script of the public cloud workers.
const CLOUD_SCRIPT: &str = "xtask/scripts/testbox-cloud.mjs";

/// The public cloud workers, each on its own box, with the suites that each
/// attempts.
const CLOUD_WORKERS: [(&str, &[VerificationSuite]); 3] = [
    (
        "cloud-crates",
        &[
            VerificationSuite::ToolchainPins,
            VerificationSuite::CloudCrates,
            VerificationSuite::CloudOpenapi,
            VerificationSuite::CloudOpenapiLint,
        ],
    ),
    (
        "cloud-app",
        &[VerificationSuite::CloudApp, VerificationSuite::CloudDesktop],
    ),
    (
        "cloud-web",
        &[
            VerificationSuite::CloudTypecheck,
            VerificationSuite::CloudMockups,
            VerificationSuite::CloudSite,
            VerificationSuite::CloudFixtures,
            VerificationSuite::CloudEmails,
        ],
    ),
];

/// Shard totals of the two Mokly suites that produce evidence reports.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct ShardTotals {
    /// Number of viewer shards, each on its own box.
    pub(super) viewer: NonZeroU8,
    /// Number of browser shards, each on its own box.
    pub(super) browser: NonZeroU8,
}

impl ShardTotals {
    /// Parse shard totals from the JSON text of the CI shard file.
    fn parse(text: &str) -> Result<Self> {
        Ok(serde_json::from_str(text)?)
    }

    /// Parse the CI shard file that the build embedded.
    pub(super) fn embedded() -> Result<Self> {
        Self::parse(CI_SHARDS)
    }
}

/// One command of a remote run, on its own box: a Node script that first
/// checks the source fingerprint, then runs its suites.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RunCommand {
    /// Stable command, report and log name.
    pub(crate) name: String,
    /// The Node script, relative to the root, that the box runs.
    script: String,
    /// The arguments after `--expect FINGERPRINT`.
    arguments: Vec<String>,
    /// Whether this command must produce a report.
    pub(crate) report: bool,
}

impl RunCommand {
    /// A command without a report, for a caller's plan.
    ///
    /// The box runs `node SCRIPT --expect FINGERPRINT ARGUMENTS` in a shell
    /// after the modification-time refresh, and the name names the command's
    /// log. So the name holds only lowercase letters, digits, and `-`, and the
    /// script and each argument hold only ASCII letters, digits, and `-_./,:=`.
    pub fn new(name: &str, script: &str, arguments: &[&str]) -> Result<Self> {
        let named = !name.is_empty()
            && name
                .bytes()
                .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-');
        if !named {
            return Err(Error::InvalidCommand {
                value: name.to_owned(),
            });
        }
        if let Some(value) = [script]
            .iter()
            .chain(arguments)
            .find(|value| !shell_safe(value))
        {
            return Err(Error::InvalidCommand {
                value: (*value).to_owned(),
            });
        }
        Ok(Self::trusted(
            name.to_owned(),
            script,
            arguments.iter().map(|argument| (*argument).to_owned()),
        ))
    }

    /// A command from closed values that need no validation.
    fn trusted(name: String, script: &str, arguments: impl IntoIterator<Item = String>) -> Self {
        Self {
            name,
            script: script.to_owned(),
            arguments: arguments.into_iter().collect(),
            report: false,
        }
    }

    /// The command's name, which also names its log and its report.
    pub fn name(&self) -> &str {
        &self.name
    }

    /// Format the box command from its validated values and the fingerprint.
    pub fn shell_command(&self, fingerprint: &str) -> String {
        let mut command = format!(
            "node scripts/verification/refresh-source-mtimes.mjs && node {} --expect {fingerprint}",
            self.script
        );
        for argument in &self.arguments {
            command.push(' ');
            command.push_str(argument);
        }
        command
    }
}

/// Whether a value needs no shell quoting.
fn shell_safe(value: &str) -> bool {
    !value.is_empty()
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"-_./,:=".contains(&byte))
}

/// Parse the embedded CI shard totals and plan the public complete gate.
pub(crate) fn commands(dependency_audit: DependencyAudit) -> Result<Vec<RunCommand>> {
    Ok(commands_for(ShardTotals::embedded()?, dependency_audit))
}

/// Assign the repository, viewer, browser, delivery and public cloud commands
/// in box order.
pub(super) fn commands_for(
    totals: ShardTotals,
    dependency_audit: DependencyAudit,
) -> Vec<RunCommand> {
    let mut commands = vec![suite(
        "repository".to_owned(),
        "repository",
        [
            "--dependency-audit".to_owned(),
            dependency_audit.to_string(),
        ],
    )];
    for (name, total) in [("viewer", totals.viewer), ("browser", totals.browser)] {
        let total = total.get();
        commands.extend((1..=total).map(|index| RunCommand {
            report: true,
            ..suite(
                format!("{name}-{index}-of-{total}"),
                name,
                ["--shard".to_owned(), format!("{index}/{total}")],
            )
        }));
    }
    commands.push(suite("static-delivery".to_owned(), "static-delivery", []));
    commands.extend(CLOUD_WORKERS.map(|(name, suites)| {
        let suites: Vec<_> = suites.iter().map(|suite| suite.as_str()).collect();
        RunCommand::trusted(
            name.to_owned(),
            CLOUD_SCRIPT,
            ["--suites".to_owned(), suites.join(",")],
        )
    }));
    commands
}

/// One Mokly suite command of the suite script.
fn suite<const N: usize>(name: String, suite: &str, options: [String; N]) -> RunCommand {
    RunCommand::trusted(
        name,
        SUITE_SCRIPT,
        ["--suite".to_owned(), suite.to_owned()]
            .into_iter()
            .chain(options),
    )
}
