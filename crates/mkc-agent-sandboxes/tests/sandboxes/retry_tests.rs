//! Jobs whose step failed: the next claim tries again, and a job ends or gives up after its
//! third attempt.

use mkc_agent_sandboxes::codes::ConnectCodeIssuerMock;
use mkc_agent_sandboxes::error::ErrorOptionExt;
use mkc_branch_sandbox::error::Error;
use mkc_branch_sandbox::outcome::{CheckoutOutcome, CheckoutSource, ResumeOutcome};
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_branch_sandbox::request::ConnectCode;
use mkc_github_interface::credentials::{Secret, TokensMock};
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use sandbox_interface::ProviderRef;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::support::clock::base;
use crate::support::database::{Fixture, GitHub, WORKSPACE, project};
use crate::support::requests::{CLONE_TOKEN, checkout, code_request, connect};
use crate::support::workers::{start_jobs, until};

/// Record 1, in project 2, gets no clone token; record 2 gets no connect code; and `connect`
/// does not start for record 3. Each step runs once in each of the three claims.
#[tokio::test(start_paused = true)]
async fn a_failed_token_mint_code_issue_or_connect_start_tries_again_and_ends_after_three() {
    let fixture = Fixture::new();
    let second = fixture.project(WORKSPACE, 2, GitHub::Connected);
    let mint = fixture.insert(fixture.branch(second, 1), 1, base());
    let [code, connect_start] =
        [2, 3].map(|number| fixture.insert(fixture.branch(project(1), number), number, base()));
    let mocks = Unimock::new((
        BranchSandboxProviderMock::create
            .each_call(matching!(_))
            .answers(&|_, record| Ok(ProviderRef::new(format!("sbx-{}", record.id.as_u128() - 1000))))
            .n_times(3),
        BranchSandboxProviderMock::resume
            .each_call(matching!(_))
            .answers(&|_, _| Ok(ResumeOutcome::Running))
            .n_times(9),
        TokensMock::repository_read
            .each_call(matching!(42, 142))
            .answers(&|_, _, _| Err(mkc_github_interface::error::Error::Unavailable))
            .n_times(3),
        TokensMock::repository_read
            .each_call(matching!(41, 141))
            .answers(&|_, _, _| Ok(Secret::new(CLONE_TOKEN.into())))
            .n_times(2),
        BranchSandboxProviderMock::check_out
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-2" && *request == checkout(2)))
            .returns(Ok(CheckoutOutcome::CheckedOut {
                source: CheckoutSource::StartBranch,
            }))
            .once(),
        BranchSandboxProviderMock::check_out
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-3" && *request == checkout(3)))
            .returns(Ok(CheckoutOutcome::CheckedOut {
                source: CheckoutSource::StartBranch,
            }))
            .once(),
        ConnectCodeIssuerMock::issue
            .each_call(matching!((request) if **request == code_request(2)))
            .answers(&|_, _| None.ok_or_internal("the connect codes are unavailable"))
            .n_times(3),
        ConnectCodeIssuerMock::issue
            .each_call(matching!((request) if **request == code_request(3)))
            .answers(&|_, _| Ok(ConnectCode::new("code-3")))
            .n_times(3),
        BranchSandboxProviderMock::start_connect
            .each_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-3" && *request == connect(3)))
            .answers(&|_, _, _| Err(Error::ConnectFailed))
            .n_times(3),
        BranchSandboxProviderMock::destroy
            .each_call(matching!((sandbox) if ["sbx-1", "sbx-2", "sbx-3"].contains(&sandbox.as_str())))
            .answers(&|_, _| Ok(()))
            .n_times(3),
    ));

    let jobs = start_jobs(&fixture, &mocks, 8);
    let sandboxes = [mint, code, connect_start];
    until(&fixture, "the failed starts", || {
        fixture.settled(&sandboxes)
    })
    .await;
    jobs.stop().await;

    for sandbox in sandboxes {
        fixture.assert_ended(sandbox, "start-failed", SandboxEndCause::StartFailed);
    }
}

#[tokio::test(start_paused = true)]
async fn a_pause_job_gives_up_after_three_attempts() {
    let fixture = Fixture::new();
    let sandbox = fixture.insert(fixture.branch(project(1), 1), 1, base());
    fixture.make_running(sandbox);
    fixture.pause(sandbox, base(), Uuid::from_u128(9001));
    let mocks = Unimock::new(
        BranchSandboxProviderMock::pause
            .each_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .answers(&|_, _| Err(Error::Unavailable))
            .n_times(3),
    );

    let jobs = start_jobs(&fixture, &mocks, 4);
    until(&fixture, "the pause job", || {
        fixture.row(sandbox).job.is_none()
    })
    .await;
    jobs.stop().await;

    assert_eq!(fixture.row(sandbox).state, "paused");
}
