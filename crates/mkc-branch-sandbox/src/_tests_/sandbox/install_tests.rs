//! The lockfile ladder of the cloud builds, its environment, its time limit and its outcomes.

use std::time::Duration;

use sandbox_interface::ProcessStreamOutcome;

use crate::outcome::InstallOutcome;
use crate::provider::BranchSandboxProvider;
use crate::request::InstallRequest;

use super::support::{
    Call, Harness, Reply, ended, exit, gone, output, process, provider, provider_ref, variant,
};

const ENVIRONMENT: &[(&str, &str)] = &[
    ("CI", "1"),
    ("COREPACK_ENABLE_DOWNLOAD_PROMPT", "0"),
    ("FORCE_COLOR", "0"),
    ("GIT_TERMINAL_PROMPT", "0"),
    ("NO_COLOR", "1"),
];

/// The time limit of the whole install in these tests, in seconds.
const LIMIT: u64 = 600;

const LOCKFILES: [&str; 6] = [
    "pnpm-lock.yaml",
    "yarn.lock",
    "package-lock.json",
    "npm-shrinkwrap.json",
    "bun.lock",
    "bun.lockb",
];

fn request(config_path: &str) -> InstallRequest {
    InstallRequest {
        config_path: config_path.into(),
        time_limit: Duration::from_secs(LIMIT),
    }
}

/// The lockfile probe over the candidate folders, nearest first.
fn tracked(folders: &[&str]) -> Call {
    let mut args = vec!["ls-files".to_owned(), "-z".to_owned(), "--".to_owned()];
    for folder in folders {
        for lock in LOCKFILES {
            args.push(match *folder {
                "" => lock.to_owned(),
                folder => format!("{folder}/{lock}"),
            });
        }
    }
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    process("git", &args, "/workspace/repo", ENVIRONMENT, LIMIT)
}

fn run(program: &str, args: &[&str], cwd: &str) -> Call {
    process(program, args, cwd, ENVIRONMENT, LIMIT)
}

async fn install(config_path: &str, replies: Vec<Reply>) -> (InstallOutcome, Vec<Call>) {
    let (harness, backend) = Harness::processes(replies);
    let outcome = provider(backend)
        .install(provider_ref(), request(config_path))
        .await
        .unwrap();
    (outcome, harness.calls())
}

/// One case of the ladder: the configuration path, the candidate folders of
/// the probe, the scripted replies, the processes after the probe, and the outcome.
type LadderCase = (
    &'static str,
    &'static [&'static str],
    Vec<Reply>,
    Vec<Call>,
    InstallOutcome,
);

#[tokio::test(start_paused = true)]
async fn the_nearest_tracked_lockfile_selects_the_install_command() {
    let root = "mokly.config.json";
    let nested = "apps/web/mokly.config.json";
    let npm = || run("npm", &["ci", "--no-audit", "--no-fund"], "/workspace/repo");
    let cases: Vec<(&str, LadderCase)> = vec![
        (
            "npm",
            (
                root,
                &[""],
                vec![output(0, "package-lock.json\0"), exit(0)],
                vec![npm()],
                InstallOutcome::Installed,
            ),
        ),
        (
            "npm shrinkwrap",
            (
                root,
                &[""],
                vec![output(0, "npm-shrinkwrap.json\0"), exit(0)],
                vec![npm()],
                InstallOutcome::Installed,
            ),
        ),
        (
            "pnpm before yarn",
            (
                nested,
                &["apps/web", "apps", ""],
                vec![
                    output(
                        0,
                        "apps/web/yarn.lock\0apps/web/pnpm-lock.yaml\0package-lock.json\0",
                    ),
                    exit(0),
                ],
                vec![run(
                    "corepack",
                    &["pnpm", "install", "--frozen-lockfile"],
                    "/workspace/repo/apps/web",
                )],
                InstallOutcome::Installed,
            ),
        ),
        (
            "classic yarn in a parent folder",
            (
                nested,
                &["apps/web", "apps", ""],
                vec![
                    output(0, "apps/yarn.lock\0package-lock.json\0"),
                    output(0, "1.22.22\n"),
                    exit(0),
                ],
                vec![
                    run("corepack", &["yarn", "--version"], "/workspace/repo/apps"),
                    run(
                        "corepack",
                        &["yarn", "install", "--frozen-lockfile", "--non-interactive"],
                        "/workspace/repo/apps",
                    ),
                ],
                InstallOutcome::Installed,
            ),
        ),
        (
            "bun nearer than npm",
            (
                nested,
                &["apps/web", "apps", ""],
                vec![output(0, "apps/web/bun.lock\0package-lock.json\0")],
                vec![],
                InstallOutcome::NothingToInstall,
            ),
        ),
        (
            "no lockfile",
            (
                nested,
                &["apps/web", "apps", ""],
                vec![output(0, "")],
                vec![],
                InstallOutcome::NothingToInstall,
            ),
        ),
    ];
    for (name, (config, folders, replies, commands, expected)) in cases {
        let (outcome, calls) = install(config, replies).await;
        assert_eq!(outcome, expected, "{name}");
        let mut expected_calls = vec![tracked(folders)];
        expected_calls.extend(commands);
        assert_eq!(calls, expected_calls, "{name}");
    }
}

#[tokio::test(start_paused = true)]
async fn yarn_berry_installs_with_an_immutable_lockfile() {
    let replies = vec![output(0, "yarn.lock\0"), output(0, "4.5.1\n"), exit(0)];
    let (outcome, calls) = install("mokly.config.json", replies).await;
    assert_eq!(outcome, InstallOutcome::Installed);
    let expected = [
        tracked(&[""]),
        run("corepack", &["yarn", "--version"], "/workspace/repo"),
        run(
            "corepack",
            &["yarn", "install", "--immutable"],
            "/workspace/repo",
        ),
    ];
    assert_eq!(calls, expected);
}

#[tokio::test(start_paused = true)]
async fn a_failed_or_late_install_reports_its_outcome() {
    let npm = |reply| vec![output(0, "package-lock.json\0"), reply];
    let cases = [
        (
            "install exit",
            npm(exit(1)),
            InstallOutcome::Failed { exit_code: Some(1) },
        ),
        (
            "install late",
            npm(ended(ProcessStreamOutcome::DeadlineExpired)),
            InstallOutcome::TimedOut,
        ),
        (
            "probe exit",
            vec![exit(128)],
            InstallOutcome::Failed {
                exit_code: Some(128),
            },
        ),
        (
            "yarn version",
            vec![output(0, "yarn.lock\0"), output(0, "not a version\n")],
            InstallOutcome::Failed { exit_code: None },
        ),
    ];
    for (name, replies, expected) in cases {
        let (outcome, _) = install("mokly.config.json", replies).await;
        assert_eq!(outcome, expected, "{name}");
    }
}

#[tokio::test(start_paused = true)]
async fn an_install_in_a_gone_sandbox_reports_the_sandbox_gone() {
    let replies = vec![output(0, "package-lock.json\0"), Reply::Error(gone())];
    let (_, backend) = Harness::processes(replies);
    let result = provider(backend)
        .install(provider_ref(), request("mokly.config.json"))
        .await;
    assert_eq!(result.map_err(|error| variant(&error)), Err("gone"));
}
