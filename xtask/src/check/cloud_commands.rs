//! Public cloud suites over the combined Cargo and npm workspaces.

use std::iter;

use crate::command::CommandSpec;

use super::cloud_crates::crate_commands;
use super::cloud_shards::{app_commands, mockup_commands, site_commands};
use super::request::{Shard, VerificationSuite};
use super::tasks::{Task, task_commands};

/// Every command of one public cloud suite, each through the strict skip
/// validator.
pub(super) fn cloud_commands(suite: VerificationSuite, shard: Option<Shard>) -> Vec<CommandSpec> {
    let commands = match suite {
        VerificationSuite::CloudCrates => crate_commands(),
        VerificationSuite::ToolchainPins => vec![cargo(&["xtask", "toolchain-pins"])],
        VerificationSuite::CloudTypecheck => built(["cloud:typecheck"]),
        VerificationSuite::CloudApp => app_commands(),
        VerificationSuite::CloudMockups => mockup_commands(shard),
        VerificationSuite::CloudSite => site_commands(shard),
        VerificationSuite::CloudOpenapi => vec![cargo(&["xtask", "openapi", "--check"])],
        VerificationSuite::CloudFixtures => task_commands(Task::MoklyFixtures { check: true }),
        VerificationSuite::CloudEmails => task_commands(Task::EmailTemplates { check: true }),
        VerificationSuite::CloudOpenapiLint => vec![cargo(&["xtask", "openapi-lint"])],
        VerificationSuite::CloudDesktop => {
            let mut commands = built([]);
            commands.push(
                npm(&["test", "--workspace", "@mokly-cloud/desktop"])
                    .with_environment("CI", Some("1")),
            );
            commands
        }
        VerificationSuite::Repository
        | VerificationSuite::Viewer
        | VerificationSuite::Native
        | VerificationSuite::Browser => Vec::new(),
    };
    strict(commands)
}

/// Run each command through the strict skip validator.
fn strict(commands: Vec<CommandSpec>) -> Vec<CommandSpec> {
    commands
        .into_iter()
        .map(CommandSpec::reject_skips)
        .collect()
}

/// `npm run build`, then each root npm script in order.
pub(super) fn built<const N: usize>(scripts: [&str; N]) -> Vec<CommandSpec> {
    iter::once(npm(&["run", "build"]))
        .chain(scripts.into_iter().map(|script| npm(&["run", script])))
        .collect()
}

fn cargo(args: &[&str]) -> CommandSpec {
    CommandSpec::new("cargo").args(args.iter().copied())
}

/// One `npm` command.
pub(super) fn npm(args: &[&str]) -> CommandSpec {
    CommandSpec::new("npm").args(args.iter().copied())
}
