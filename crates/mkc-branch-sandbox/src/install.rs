//! The dependency install in the lockfile order of the cloud builds.
//!
//! The candidate folders are the configuration's folder and each parent up to
//! the repository root. The nearest folder with a tracked lockfile wins, and in
//! it `pnpm-lock.yaml`, then `yarn.lock`, then `package-lock.json` or
//! `npm-shrinkwrap.json`. A Bun lockfile, or no lockfile, installs nothing.

use std::collections::{BTreeMap, BTreeSet};

use sandbox_interface::{ProviderRef, SandboxProcesses};
use semver::Version;
use tokio::time::Instant;

use crate::error::{Error, Result};
use crate::outcome::InstallOutcome;
use crate::paths::REPO;
use crate::process::{Command, Run, run};
use crate::request::InstallRequest;

const LOCKFILES: [&str; 6] = [
    "pnpm-lock.yaml",
    "yarn.lock",
    "package-lock.json",
    "npm-shrinkwrap.json",
    "bun.lock",
    "bun.lockb",
];

/// The environment of every install process, as in the cloud builds.
const ENVIRONMENT: [(&str, &str); 5] = [
    ("CI", "1"),
    ("NO_COLOR", "1"),
    ("FORCE_COLOR", "0"),
    ("GIT_TERMINAL_PROMPT", "0"),
    ("COREPACK_ENABLE_DOWNLOAD_PROMPT", "0"),
];

pub(crate) async fn install(
    processes: &dyn SandboxProcesses,
    sandbox: &ProviderRef,
    request: &InstallRequest,
) -> Result<InstallOutcome> {
    let installer = Installer {
        processes,
        sandbox,
        cutoff: Instant::now() + request.time_limit,
    };
    installer.install(&request.config_path).await
}

/// One install whose processes share one time limit.
struct Installer<'a> {
    processes: &'a dyn SandboxProcesses,
    sandbox: &'a ProviderRef,
    cutoff: Instant,
}

impl Installer<'_> {
    async fn install(&self, config_path: &str) -> Result<InstallOutcome> {
        let candidates = directories(config_path);
        let mut argv = vec!["ls-files".to_owned(), "-z".to_owned(), "--".to_owned()];
        for parent in &candidates {
            argv.extend(LOCKFILES.iter().map(|lock| relative(parent, lock)));
        }
        let tracked = match self.process("git", argv, REPO.into(), true).await {
            Run::Exited { code: 0, stdout } => stdout,
            other => return ended(other),
        };
        let tracked: BTreeSet<&[u8]> = tracked.split(|byte| *byte == 0).collect();
        for parent in candidates {
            let has = |lock: &str| tracked.contains(relative(&parent, lock).as_bytes());
            let cwd = directory(&parent);
            let (program, argv): (&str, &[&str]) = if has("pnpm-lock.yaml") {
                ("corepack", &["pnpm", "install", "--frozen-lockfile"])
            } else if has("yarn.lock") {
                let probe = args(&["yarn", "--version"]);
                let stdout = match self.process("corepack", probe, cwd.clone(), true).await {
                    Run::Exited { code: 0, stdout } => stdout,
                    other => return ended(other),
                };
                let Some(version) = str::from_utf8(&stdout)
                    .ok()
                    .and_then(|version| Version::parse(version.trim()).ok())
                else {
                    return Ok(InstallOutcome::Failed { exit_code: None });
                };
                if version.major == 1 {
                    (
                        "corepack",
                        &["yarn", "install", "--frozen-lockfile", "--non-interactive"],
                    )
                } else {
                    ("corepack", &["yarn", "install", "--immutable"])
                }
            } else if has("package-lock.json") || has("npm-shrinkwrap.json") {
                ("npm", &["ci", "--no-audit", "--no-fund"])
            } else if has("bun.lock") || has("bun.lockb") {
                return Ok(InstallOutcome::NothingToInstall);
            } else {
                continue;
            };
            return match self.process(program, args(argv), cwd, false).await {
                Run::Exited { code: 0, .. } => Ok(InstallOutcome::Installed),
                other => ended(other),
            };
        }
        Ok(InstallOutcome::NothingToInstall)
    }

    /// Run one process with the time that is left of the step.
    async fn process(&self, program: &str, args: Vec<String>, cwd: String, probe: bool) -> Run {
        let command = Command {
            program: program.into(),
            args,
            cwd,
            envs: ENVIRONMENT
                .iter()
                .map(|(name, value)| ((*name).to_owned(), (*value).to_owned()))
                .collect::<BTreeMap<_, _>>(),
            time_limit: self.cutoff.saturating_duration_since(Instant::now()),
            capture_stdout: probe,
        };
        run(self.processes, self.sandbox, command).await
    }
}

/// The outcome of a process that did not exit with 0.
fn ended(run: Run) -> Result<InstallOutcome> {
    match run {
        Run::Gone => Err(Error::Gone),
        Run::TimedOut => Ok(InstallOutcome::TimedOut),
        other => Ok(InstallOutcome::Failed {
            exit_code: other.exit_code(),
        }),
    }
}

fn args(values: &[&str]) -> Vec<String> {
    values.iter().map(|value| (*value).to_owned()).collect()
}

/// The configuration's folder and each parent, nearest first, relative to the root.
fn directories(config_path: &str) -> Vec<String> {
    let mut current = config_path
        .rsplit_once('/')
        .map_or("", |(parent, _)| parent);
    let mut result = vec![current.to_owned()];
    while !current.is_empty() {
        current = current.rsplit_once('/').map_or("", |(parent, _)| parent);
        result.push(current.to_owned());
    }
    result
}

fn directory(relative: &str) -> String {
    if relative.is_empty() {
        REPO.into()
    } else {
        format!("{REPO}/{relative}")
    }
}

fn relative(parent: &str, file: &str) -> String {
    if parent.is_empty() {
        file.into()
    } else {
        format!("{parent}/{file}")
    }
}
