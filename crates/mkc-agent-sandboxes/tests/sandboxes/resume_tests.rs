//! The resume job of a paused record.

use std::time::Duration;

use mkc_branch_sandbox::outcome::ResumeOutcome;
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::support::clock::{base, time};
use crate::support::database::{Fixture, project};
use crate::support::records::Sandbox;
use crate::support::workers::{start_jobs, until};

/// A record that ran, paused with its pause job done, and that a message resumed at the base
/// time. Its link went offline at the pause.
fn resumed(fixture: &Fixture) -> Sandbox {
    let sandbox = fixture.insert(fixture.branch(project(1), 1), 1, time(-600));
    fixture.make_running(sandbox);
    fixture.offline(sandbox, time(-590), time(-300));
    let pause = Uuid::from_u128(9001);
    fixture.pause(sandbox, time(-300), pause);
    fixture.finish(sandbox, pause);
    fixture.resume(sandbox, base(), Uuid::from_u128(9002));
    sandbox
}

#[tokio::test(start_paused = true)]
async fn a_resume_runs_once_the_link_is_online_again() {
    let fixture = Fixture::new();
    let sandbox = resumed(&fixture);
    let mocks = Unimock::new(
        BranchSandboxProviderMock::resume
            .next_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ResumeOutcome::Running)),
    );

    let jobs = start_jobs(&fixture, &mocks, 4);
    tokio::time::sleep(Duration::from_secs(30)).await;
    assert_eq!(
        fixture.row(sandbox).state,
        "starting",
        "the job waits for the link"
    );
    fixture.reconnect(sandbox, time(30));
    until(&fixture, "the resume", || {
        fixture.row(sandbox).state != "starting"
    })
    .await;
    jobs.stop().await;

    let row = fixture.row(sandbox);
    assert_eq!(
        (row.state.as_str(), row.job.as_deref(), row.renewed_at),
        ("running", None, Some(base())),
        "the job records the renewal of its resume"
    );
}

#[tokio::test(start_paused = true)]
async fn a_resume_of_a_gone_sandbox_ends_the_record_as_lost() {
    let fixture = Fixture::new();
    let sandbox = resumed(&fixture);
    let mocks = Unimock::new((
        BranchSandboxProviderMock::resume
            .next_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ResumeOutcome::Gone)),
        BranchSandboxProviderMock::destroy
            .next_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(())),
    ));

    let jobs = start_jobs(&fixture, &mocks, 4);
    until(&fixture, "the end", || fixture.row(sandbox).job.is_none()).await;
    jobs.stop().await;

    let row = fixture.row(sandbox);
    assert_eq!(
        (row.state.as_str(), row.end_cause.as_deref()),
        ("ended", Some("lost"))
    );
    for session in sandbox.branch.sessions {
        assert_eq!(fixture.causes(session), [SandboxEndCause::Lost]);
    }
}
