//! The clone, the branch search, the agent branch and the token file's write and delete.

use sandbox_interface::ProcessStreamOutcome;

use crate::error::Error;
use crate::outcome::{CheckoutOutcome, CheckoutSource, CheckoutStep};
use crate::provider::BranchSandboxProvider;
use crate::request::{CheckoutRequest, CloneToken};

use super::support::{
    Call, Harness, Reply, TOKEN, ended, exit, gone, process, provider, provider_ref, unavailable,
};

const HELPER: &str = "credential.helper=store --file=/home/user/.mokly-clone-credentials";
const REMOTE: &str = "https://github.com/owner/repo.git";
const PROMPT_OFF: &[(&str, &str)] = &[("GIT_TERMINAL_PROMPT", "0")];

fn request(prefer_pushed: bool) -> CheckoutRequest {
    CheckoutRequest {
        repository: "owner/repo".into(),
        start_branch: "main".into(),
        agent_branch: "mokly/fix-header".into(),
        prefer_pushed,
        token: CloneToken::new(TOKEN),
    }
}

fn token_write(token: &str) -> Call {
    Call::Write {
        root: "/home/user".into(),
        path: ".mokly-clone-credentials".into(),
        bytes: format!("https://x-access-token:{token}@github.com\n").into_bytes(),
    }
}

fn find(branch: &str) -> Call {
    let pattern = format!("refs/heads/{branch}");
    let args = [
        "-c",
        "credential.helper=",
        "-c",
        HELPER,
        "ls-remote",
        "--exit-code",
        "--heads",
        REMOTE,
        &pattern,
    ];
    process("git", &args, "/home/user", PROMPT_OFF, 120)
}

fn remove() -> Call {
    let args = ["-rf", "--", "/workspace/repo"];
    process("rm", &args, "/home/user", PROMPT_OFF, 120)
}

fn clone(branch: &str) -> Call {
    let args = [
        "-c",
        "credential.helper=",
        "-c",
        HELPER,
        "clone",
        "--no-tags",
        "--single-branch",
        "--branch",
        branch,
        REMOTE,
        "/workspace/repo",
    ];
    process("git", &args, "/home/user", PROMPT_OFF, 600)
}

fn agent_branch() -> Call {
    let args = ["switch", "--create", "mokly/fix-header"];
    process("git", &args, "/workspace/repo", PROMPT_OFF, 120)
}

fn delete() -> Call {
    let args = ["-f", "--", "/home/user/.mokly-clone-credentials"];
    process("rm", &args, "/home/user", PROMPT_OFF, 120)
}

async fn check_out(
    request: CheckoutRequest,
    replies: Vec<Reply>,
) -> (Result<CheckoutOutcome, Error>, Vec<Call>) {
    let (harness, backend) = Harness::files_and_processes(vec![Ok(())], replies);
    let outcome = provider(backend).check_out(provider_ref(), request).await;
    (outcome, harness.calls())
}

#[tokio::test]
async fn a_first_start_clones_the_start_branch_and_makes_the_agent_branch_there() {
    let replies = vec![exit(0), exit(0), exit(0), exit(0), exit(0)];
    let (outcome, calls) = check_out(request(false), replies).await;
    assert_eq!(
        outcome.unwrap(),
        CheckoutOutcome::CheckedOut {
            source: CheckoutSource::StartBranch
        }
    );
    let expected = [
        token_write(TOKEN),
        find("main"),
        remove(),
        clone("main"),
        agent_branch(),
        delete(),
    ];
    assert_eq!(calls, expected);
    assert!(!format!("{:?}", request(false)).contains(TOKEN));
}

#[tokio::test]
async fn a_missing_start_branch_clones_nothing_and_deletes_the_token() {
    for prefer_pushed in [false, true] {
        let mut replies = vec![exit(2), exit(0)];
        let mut expected = vec![token_write(TOKEN), find("main"), delete()];
        if prefer_pushed {
            replies.insert(0, exit(2));
            expected.insert(1, find("mokly/fix-header"));
        }
        let (outcome, calls) = check_out(request(prefer_pushed), replies).await;
        assert_eq!(outcome.unwrap(), CheckoutOutcome::StartBranchMissing);
        assert_eq!(calls, expected, "prefer_pushed {prefer_pushed}");
    }
}

#[tokio::test]
async fn a_start_after_a_loss_clones_the_agent_branch_that_github_has() {
    let replies = vec![exit(0), exit(0), exit(0), exit(0)];
    let (outcome, calls) = check_out(request(true), replies).await;
    assert_eq!(
        outcome.unwrap(),
        CheckoutOutcome::CheckedOut {
            source: CheckoutSource::AgentBranch
        }
    );
    let expected = [
        token_write(TOKEN),
        find("mokly/fix-header"),
        remove(),
        clone("mokly/fix-header"),
        delete(),
    ];
    assert_eq!(calls, expected);
}

#[tokio::test]
async fn a_start_after_a_loss_without_a_pushed_agent_branch_starts_from_the_start_branch() {
    let replies = vec![exit(2), exit(0), exit(0), exit(0), exit(0), exit(0)];
    let (outcome, calls) = check_out(request(true), replies).await;
    assert_eq!(
        outcome.unwrap(),
        CheckoutOutcome::CheckedOut {
            source: CheckoutSource::StartBranch
        }
    );
    let expected = [
        token_write(TOKEN),
        find("mokly/fix-header"),
        find("main"),
        remove(),
        clone("main"),
        agent_branch(),
        delete(),
    ];
    assert_eq!(calls, expected);
}

/// One failed step: its name, the replies before the token delete, the
/// processes before the token delete, the step and its exit code.
type StepCase = (
    &'static str,
    Vec<Reply>,
    Vec<Call>,
    CheckoutStep,
    Option<i32>,
);

#[tokio::test]
async fn a_failed_step_stops_the_check_out_and_still_deletes_the_token() {
    let cases: Vec<StepCase> = vec![
        (
            "search",
            vec![exit(128)],
            vec![find("main")],
            CheckoutStep::FindBranch,
            Some(128),
        ),
        (
            "removal",
            vec![exit(0), exit(1)],
            vec![find("main"), remove()],
            CheckoutStep::Clone,
            Some(1),
        ),
        (
            "clone",
            vec![
                exit(0),
                exit(0),
                ended(ProcessStreamOutcome::DeadlineExpired),
            ],
            vec![find("main"), remove(), clone("main")],
            CheckoutStep::Clone,
            None,
        ),
        (
            "agent branch",
            vec![exit(0), exit(0), exit(0), exit(128)],
            vec![find("main"), remove(), clone("main"), agent_branch()],
            CheckoutStep::AgentBranch,
            Some(128),
        ),
    ];
    for (name, mut replies, steps, step, exit_code) in cases {
        replies.push(exit(0));
        let (outcome, calls) = check_out(request(false), replies).await;
        assert_eq!(
            outcome.unwrap(),
            CheckoutOutcome::Failed { step, exit_code },
            "{name}"
        );
        let mut expected = vec![token_write(TOKEN)];
        expected.extend(steps);
        expected.push(delete());
        assert_eq!(calls, expected, "{name}");
    }
}

#[tokio::test]
async fn a_failed_token_write_runs_no_git_and_still_deletes_the_token() {
    let (harness, backend) = Harness::files_and_processes(vec![Err(unavailable())], vec![exit(0)]);
    let outcome = provider(backend)
        .check_out(provider_ref(), request(false))
        .await;
    assert_eq!(
        outcome.unwrap(),
        CheckoutOutcome::Failed {
            step: CheckoutStep::Credentials,
            exit_code: None
        }
    );
    assert_eq!(harness.calls(), [token_write(TOKEN), delete()]);
}

#[tokio::test]
async fn a_failed_token_delete_fails_the_check_out() {
    let failures = [(exit(1), Some(1)), (Reply::Error(unavailable()), None)];
    for (deletion, exit_code) in failures {
        let replies = vec![exit(0), exit(0), exit(0), exit(0), deletion];
        let (outcome, _) = check_out(request(false), replies).await;
        let step = CheckoutStep::DeleteCredentials;
        assert_eq!(
            outcome.unwrap(),
            CheckoutOutcome::Failed { step, exit_code }
        );
    }
    let replies = vec![Reply::Error(gone()), Reply::Error(gone())];
    let (outcome, calls) = check_out(request(false), replies).await;
    assert!(matches!(outcome, Err(Error::Gone)));
    assert_eq!(calls, [token_write(TOKEN), find("main"), delete()]);
}

#[tokio::test]
async fn the_token_file_percent_encodes_bytes_that_would_break_its_line() {
    let mut request = request(false);
    request.token = CloneToken::new("a b@c:d/e\nf");
    let (harness, backend) = Harness::files_and_processes(vec![Ok(())], vec![exit(2), exit(0)]);
    provider(backend)
        .check_out(provider_ref(), request)
        .await
        .unwrap();
    let calls = harness.calls();
    assert_eq!(calls[0], token_write("a%20b%40c%3Ad%2Fe%0Af"));
}
