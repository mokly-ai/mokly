//! The clone of the work tree, with a token file that the check out always deletes.

use std::collections::BTreeMap;
use std::ops::ControlFlow;
use std::time::Duration;

use sandbox_interface::{BackendWriteFileRequest, ProviderRef, SandboxFiles, SandboxProcesses};
use tokio::time::timeout;

use crate::error::{Error, Result};
use crate::lifecycle::CALL_LIMIT;
use crate::outcome::{CheckoutOutcome, CheckoutSource, CheckoutStep};
use crate::paths::{CREDENTIAL_FILE, CREDENTIAL_PATH, HOME, REPO};
use crate::process::{Command, Run, run};
use crate::request::CheckoutRequest;

/// The time limit of each short process of the check out.
const STEP_LIMIT: Duration = Duration::from_secs(120);

/// The time limit of the clone.
const CLONE_LIMIT: Duration = Duration::from_secs(600);

/// The exit code of `git ls-remote --exit-code` when no ref matches.
const NO_MATCHING_REF: i32 = 2;

/// One check out. Git reads the token only from the credential file.
pub(crate) struct Checkout<'a> {
    pub(crate) files: &'a dyn SandboxFiles,
    pub(crate) processes: &'a dyn SandboxProcesses,
    pub(crate) sandbox: &'a ProviderRef,
    pub(crate) request: &'a CheckoutRequest,
}

impl Checkout<'_> {
    /// Clone, then delete the token file whatever the clone's result.
    pub(crate) async fn run(&self) -> Result<CheckoutOutcome> {
        let outcome = match self.clone_work_tree().await {
            ControlFlow::Continue(outcome) | ControlFlow::Break(outcome) => outcome,
        };
        let delete = command("rm", &["-f", "--", CREDENTIAL_PATH], HOME, STEP_LIMIT);
        match run(self.processes, self.sandbox, delete).await {
            Run::Exited { code: 0, .. } => Ok(outcome),
            Run::Gone => Err(Error::Gone),
            failed => Ok(CheckoutOutcome::Failed {
                step: CheckoutStep::DeleteCredentials,
                exit_code: failed.exit_code(),
            }),
        }
    }

    async fn clone_work_tree(&self) -> ControlFlow<CheckoutOutcome, CheckoutOutcome> {
        self.write_token().await?;
        let pushed = self.request.prefer_pushed && self.exists(&self.request.agent_branch).await?;
        let start_exists = self.exists(&self.request.start_branch).await?;
        if !start_exists && !pushed {
            return ControlFlow::Break(CheckoutOutcome::StartBranchMissing);
        }
        let branch = if start_exists {
            &self.request.start_branch
        } else {
            &self.request.agent_branch
        };
        let remove = command("rm", &["-rf", "--", REPO], HOME, STEP_LIMIT);
        self.require(CheckoutStep::Clone, remove).await?;
        let clone = git_with_token(
            &[
                "clone",
                "--no-tags",
                "--single-branch",
                "--branch",
                branch,
                &self.remote(),
                REPO,
            ],
            HOME,
            CLONE_LIMIT,
        );
        self.require(CheckoutStep::Clone, clone).await?;
        if start_exists {
            self.switch_to_agent_branch(pushed).await?;
        }
        let key = format!("branch.{}.gh-merge-base", self.request.agent_branch);
        let config = command(
            "git",
            &["config", "--local", &key, branch],
            REPO,
            STEP_LIMIT,
        );
        self.require(CheckoutStep::MergeBase, config).await?;
        let source = if pushed {
            CheckoutSource::AgentBranch
        } else {
            CheckoutSource::StartBranch
        };
        ControlFlow::Continue(CheckoutOutcome::CheckedOut { source })
    }

    async fn switch_to_agent_branch(&self, pushed: bool) -> ControlFlow<CheckoutOutcome> {
        let mut create = vec!["switch", "--create", self.request.agent_branch.as_str()];
        if pushed {
            let reference = format!("refs/heads/{}", self.request.agent_branch);
            let fetch = git_with_token(
                &["fetch", "--no-tags", "origin", &reference],
                REPO,
                CLONE_LIMIT,
            );
            self.require(CheckoutStep::FetchAgentBranch, fetch).await?;
            create.push("FETCH_HEAD");
        }
        self.require(
            CheckoutStep::AgentBranch,
            command("git", &create, REPO, STEP_LIMIT),
        )
        .await
    }

    /// Write the token in Git's credential-store form, as a new 0600 file of
    /// the workload user, which is how the backends write a new file.
    async fn write_token(&self) -> ControlFlow<CheckoutOutcome> {
        let request = BackendWriteFileRequest {
            sandbox_provider_ref: self.sandbox.clone(),
            root: HOME.into(),
            path: CREDENTIAL_FILE.into(),
            bytes: credential_line(self.request.token.expose()).into_bytes(),
        };
        match timeout(CALL_LIMIT, self.files.write_file(request)).await {
            Ok(Ok(())) => ControlFlow::Continue(()),
            _ => failed(CheckoutStep::Credentials, None),
        }
    }

    async fn exists(&self, branch: &str) -> ControlFlow<CheckoutOutcome, bool> {
        let find = git_with_token(
            &[
                "ls-remote",
                "--exit-code",
                "--heads",
                &self.remote(),
                &format!("refs/heads/{branch}"),
            ],
            HOME,
            STEP_LIMIT,
        );
        match run(self.processes, self.sandbox, find).await {
            Run::Exited { code: 0, .. } => ControlFlow::Continue(true),
            Run::Exited {
                code: NO_MATCHING_REF,
                ..
            } => ControlFlow::Continue(false),
            other => failed(CheckoutStep::FindBranch, other.exit_code()),
        }
    }

    async fn require(&self, step: CheckoutStep, command: Command) -> ControlFlow<CheckoutOutcome> {
        match run(self.processes, self.sandbox, command).await {
            Run::Exited { code: 0, .. } => ControlFlow::Continue(()),
            other => failed(step, other.exit_code()),
        }
    }

    fn remote(&self) -> String {
        format!("https://github.com/{}.git", self.request.repository)
    }
}

fn failed<T>(step: CheckoutStep, exit_code: Option<i32>) -> ControlFlow<CheckoutOutcome, T> {
    ControlFlow::Break(CheckoutOutcome::Failed { step, exit_code })
}

/// A Git command that reads credentials only from the token file. The first
/// `-c` empties the helper list, so no other helper answers, and top-level
/// `-c` options never reach the clone's own configuration.
fn git_with_token(args: &[&str], cwd: &str, time_limit: Duration) -> Command {
    let helper = format!("credential.helper=store --file={CREDENTIAL_PATH}");
    let mut argv = vec!["-c", "credential.helper=", "-c", helper.as_str()];
    argv.extend_from_slice(args);
    command("git", &argv, cwd, time_limit)
}

fn command(program: &str, args: &[&str], cwd: &str, time_limit: Duration) -> Command {
    Command {
        program: program.into(),
        args: args.iter().map(|arg| (*arg).to_owned()).collect(),
        cwd: cwd.into(),
        envs: BTreeMap::from([("GIT_TERMINAL_PROMPT".to_owned(), "0".to_owned())]),
        time_limit,
        capture_stdout: false,
    }
}

/// The credential-store line of the token. Bytes outside the URL's
/// unreserved set are percent-encoded, so no token can break the line.
fn credential_line(token: &str) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut line = String::from("https://x-access-token:");
    for byte in token.bytes() {
        if byte.is_ascii_alphanumeric() || b"-._~".contains(&byte) {
            line.push(char::from(byte));
        } else {
            line.push('%');
            line.push(char::from(HEX[usize::from(byte >> 4)]));
            line.push(char::from(HEX[usize::from(byte & 0x0f)]));
        }
    }
    line.push_str("@github.com\n");
    line
}
