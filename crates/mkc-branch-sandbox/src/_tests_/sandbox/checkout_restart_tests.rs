//! Restore the agent branch and configure its merge base on a replacement sandbox.

use crate::outcome::{CheckoutOutcome, CheckoutSource, CheckoutStep};

use super::checkout_tests::{
    HELPER, PROMPT_OFF, agent_branch, check_out, clone, delete, find, merge_base, remove, request,
    token_write,
};
use super::support::{Call, TOKEN, exit, process};

fn fetch_agent_branch() -> Call {
    process(
        "git",
        &[
            "-c",
            "credential.helper=",
            "-c",
            HELPER,
            "fetch",
            "--no-tags",
            "origin",
            "refs/heads/mokly/fix-header",
        ],
        "/workspace/repo",
        PROMPT_OFF,
        600,
    )
}

#[tokio::test]
async fn a_start_after_a_loss_clones_the_agent_branch_that_github_has() {
    let replies = vec![exit(0), exit(2), exit(0), exit(0), exit(0), exit(0)];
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
        find("main"),
        remove(),
        clone("mokly/fix-header"),
        merge_base("mokly/fix-header"),
        delete(),
    ];
    assert_eq!(calls, expected);
}

#[tokio::test]
async fn a_restart_keeps_only_the_start_branch_as_a_remote_tracking_branch() {
    let replies = (0..8).map(|_| exit(0)).collect();
    let (outcome, calls) = check_out(request(true), replies).await;
    assert_eq!(
        outcome.unwrap(),
        CheckoutOutcome::CheckedOut {
            source: CheckoutSource::AgentBranch
        }
    );
    assert_eq!(
        calls,
        [
            token_write(TOKEN),
            find("mokly/fix-header"),
            find("main"),
            remove(),
            clone("main"),
            fetch_agent_branch(),
            process(
                "git",
                &["switch", "--create", "mokly/fix-header", "FETCH_HEAD"],
                "/workspace/repo",
                PROMPT_OFF,
                120,
            ),
            merge_base("main"),
            delete(),
        ]
    );

    let replies = vec![exit(0), exit(0), exit(0), exit(0), exit(128), exit(0)];
    let (outcome, calls) = check_out(request(true), replies).await;
    assert_eq!(
        outcome.unwrap(),
        CheckoutOutcome::Failed {
            step: CheckoutStep::FetchAgentBranch,
            exit_code: Some(128),
        }
    );
    assert_eq!(
        calls,
        [
            token_write(TOKEN),
            find("mokly/fix-header"),
            find("main"),
            remove(),
            clone("main"),
            fetch_agent_branch(),
            delete(),
        ]
    );
}

#[tokio::test]
async fn a_start_after_a_loss_without_a_pushed_agent_branch_starts_from_the_start_branch() {
    let replies = vec![
        exit(2),
        exit(0),
        exit(0),
        exit(0),
        exit(0),
        exit(0),
        exit(0),
    ];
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
        merge_base("main"),
        delete(),
    ];
    assert_eq!(calls, expected);
}
