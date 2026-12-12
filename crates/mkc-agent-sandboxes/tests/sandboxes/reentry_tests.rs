//! A new claim continues a create job from the setup step of its record.

use mkc_agent_sandboxes::codes::ConnectCodeIssuerMock;
use mkc_branch_sandbox::outcome::{CheckoutOutcome, CheckoutSource, InstallOutcome, ResumeOutcome};
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_branch_sandbox::request::ConnectCode;
use mkc_github_interface::credentials::{Secret, TokensMock};
use mkc_store_interface::agent_sandboxes::BranchSandboxSetup;
use unimock::{MockFn, Unimock, matching};

use crate::support::clock::{base, time};
use crate::support::database::{Fixture, project};
use crate::support::requests::{CLONE_TOKEN, checkout, code_request, connect, install};
use crate::support::workers::{start_jobs, until};

#[tokio::test(start_paused = true)]
async fn a_create_job_whose_claim_was_lost_continues_from_its_setup_step() {
    let fixture = Fixture::new();
    let steps = [
        BranchSandboxSetup::Cloning,
        BranchSandboxSetup::StartingScreens,
        BranchSandboxSetup::Installing,
        BranchSandboxSetup::Done,
    ];
    let sandboxes = [1, 2, 3, 4]
        .map(|number| fixture.insert(fixture.branch(project(1), number), number, time(-120)));
    fixture.claim_for_a_lost_replica(time(-30));
    for (sandbox, step) in sandboxes.into_iter().zip(steps) {
        fixture.set_up(sandbox, step);
        fixture.online(sandbox, base());
    }
    let mocks = Unimock::new((
        BranchSandboxProviderMock::resume
            .each_call(matching!((sandbox) if ["sbx-1", "sbx-2", "sbx-3", "sbx-4"].contains(&sandbox.as_str())))
            .answers(&|_, _| Ok(ResumeOutcome::Running))
            .n_times(4),
        TokensMock::repository_read
            .some_call(matching!(41, 141))
            .returns(Ok(Secret::new(CLONE_TOKEN.into()))),
        BranchSandboxProviderMock::check_out
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == checkout(1)))
            .returns(Ok(CheckoutOutcome::CheckedOut {
                source: CheckoutSource::StartBranch,
            })),
        ConnectCodeIssuerMock::issue
            .some_call(matching!((request) if **request == code_request(1)))
            .returns(Ok(ConnectCode::new("code-1"))),
        ConnectCodeIssuerMock::issue
            .some_call(matching!((request) if **request == code_request(2)))
            .returns(Ok(ConnectCode::new("code-2"))),
        BranchSandboxProviderMock::start_connect
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == connect(1)))
            .returns(Ok(())),
        BranchSandboxProviderMock::start_connect
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-2" && *request == connect(2)))
            .returns(Ok(())),
        BranchSandboxProviderMock::install
            .each_call(matching!((sandbox, request) if ["sbx-1", "sbx-2", "sbx-3"].contains(&sandbox.as_str()) && *request == install()))
            .answers(&|_, _, _| Ok(InstallOutcome::Installed))
            .n_times(3),
    ));

    let jobs = start_jobs(&fixture, &mocks, 4);
    until(&fixture, "the continued starts", || {
        sandboxes
            .iter()
            .all(|sandbox| fixture.row(*sandbox).state != "starting")
    })
    .await;
    jobs.stop().await;

    for sandbox in sandboxes {
        let row = fixture.row(sandbox);
        assert_eq!(
            (row.state.as_str(), row.setup.as_str(), row.job.as_deref()),
            ("running", "done", None),
            "record {}",
            sandbox.number
        );
    }
}
