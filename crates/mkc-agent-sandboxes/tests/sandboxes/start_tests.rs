//! A start, from the claim of its create job to a running sandbox.

use mkc_agent_sandboxes::codes::ConnectCodeIssuerMock;
use mkc_branch_sandbox::outcome::{CheckoutOutcome, CheckoutSource, InstallOutcome, ResumeOutcome};
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_branch_sandbox::request::ConnectCode;
use mkc_github_interface::credentials::{Secret, TokensMock};
use sandbox_interface::ProviderRef;
use unimock::{MockFn, Unimock, matching};

use crate::support::clock::base;
use crate::support::database::{Fixture, project};
use crate::support::requests::{
    CLONE_TOKEN, checkout, checkout_after_loss, code_request, connect, correlation, install,
};
use crate::support::workers::{start_jobs, until};

#[tokio::test(start_paused = true)]
async fn a_first_start_clones_then_starts_connect_then_installs_and_runs_once_online() {
    let fixture = Fixture::new();
    let branch = fixture.branch(project(1), 1);
    let sandbox = fixture.insert(branch, 1, base());
    fixture.online(sandbox, base());
    let mocks = Unimock::new((
        BranchSandboxProviderMock::create
            .next_call(matching!((record) if *record == correlation(1, 1)))
            .returns(Ok(ProviderRef::new("sbx-1"))),
        BranchSandboxProviderMock::resume
            .next_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ResumeOutcome::Running)),
        TokensMock::repository_read
            .next_call(matching!(41, 141))
            .returns(Ok(Secret::new(CLONE_TOKEN.into()))),
        BranchSandboxProviderMock::check_out
            .next_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == checkout(1)))
            .returns(Ok(CheckoutOutcome::CheckedOut {
                source: CheckoutSource::StartBranch,
            })),
        ConnectCodeIssuerMock::issue
            .next_call(matching!((request) if **request == code_request(1)))
            .returns(Ok(ConnectCode::new("code-1"))),
        BranchSandboxProviderMock::start_connect
            .next_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == connect(1)))
            .returns(Ok(())),
        BranchSandboxProviderMock::install
            .next_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == install()))
            .returns(Ok(InstallOutcome::Installed)),
    ));

    let jobs = start_jobs(&fixture, &mocks, 4);
    until(&fixture, "the start", || {
        fixture.row(sandbox).state != "starting"
    })
    .await;
    jobs.stop().await;

    let row = fixture.row(sandbox);
    assert_eq!(
        (
            row.state.as_str(),
            row.setup.as_str(),
            row.provider_ref.as_deref(),
            row.job.as_deref()
        ),
        ("running", "done", Some("sbx-1"), None)
    );
    for session in branch.sessions {
        assert_eq!(fixture.causes(session), []);
    }
}

#[tokio::test(start_paused = true)]
async fn a_start_after_a_loss_checks_out_the_agent_branch_as_pushed() {
    let fixture = Fixture::new();
    let sandbox = fixture.insert_after_loss(fixture.branch(project(1), 1), 1, base());
    fixture.online(sandbox, base());
    let mocks = Unimock::new((
        BranchSandboxProviderMock::create
            .next_call(matching!((record) if *record == correlation(1, 1)))
            .returns(Ok(ProviderRef::new("sbx-1"))),
        BranchSandboxProviderMock::resume
            .next_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ResumeOutcome::Running)),
        TokensMock::repository_read
            .next_call(matching!(41, 141))
            .returns(Ok(Secret::new(CLONE_TOKEN.into()))),
        BranchSandboxProviderMock::check_out
            .next_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == checkout_after_loss(1)))
            .returns(Ok(CheckoutOutcome::CheckedOut {
                source: CheckoutSource::AgentBranch,
            })),
        ConnectCodeIssuerMock::issue
            .next_call(matching!((request) if **request == code_request(1)))
            .returns(Ok(ConnectCode::new("code-1"))),
        BranchSandboxProviderMock::start_connect
            .next_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == connect(1)))
            .returns(Ok(())),
        BranchSandboxProviderMock::install
            .next_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == install()))
            .returns(Ok(InstallOutcome::Installed)),
    ));

    let jobs = start_jobs(&fixture, &mocks, 4);
    until(&fixture, "the start", || {
        fixture.row(sandbox).state != "starting"
    })
    .await;
    jobs.stop().await;

    assert_eq!(fixture.row(sandbox).state, "running");
}

/// Record 1's install fails and record 2's install passes its time limit; both runs go on.
#[tokio::test(start_paused = true)]
async fn a_failed_or_late_install_does_not_fail_the_start() {
    let fixture = Fixture::new();
    let sandboxes = [1, 2].map(|number| {
        let sandbox = fixture.insert(fixture.branch(project(1), number), number, base());
        fixture.online(sandbox, base());
        sandbox
    });
    let mocks = Unimock::new((
        BranchSandboxProviderMock::create
            .each_call(matching!(_))
            .answers(&|_, record| Ok(ProviderRef::new(format!("sbx-{}", record.id.as_u128() - 1000))))
            .n_times(2),
        BranchSandboxProviderMock::resume
            .each_call(matching!(_))
            .answers(&|_, _| Ok(ResumeOutcome::Running))
            .n_times(2),
        TokensMock::repository_read
            .each_call(matching!(41, 141))
            .answers(&|_, _, _| Ok(Secret::new(CLONE_TOKEN.into())))
            .n_times(2),
        BranchSandboxProviderMock::check_out
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == checkout(1)))
            .returns(Ok(CheckoutOutcome::CheckedOut {
                source: CheckoutSource::StartBranch,
            }))
            .once(),
        BranchSandboxProviderMock::check_out
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-2" && *request == checkout(2)))
            .returns(Ok(CheckoutOutcome::CheckedOut {
                source: CheckoutSource::StartBranch,
            }))
            .once(),
        ConnectCodeIssuerMock::issue
            .some_call(matching!((request) if **request == code_request(1)))
            .returns(Ok(ConnectCode::new("code-1")))
            .once(),
        ConnectCodeIssuerMock::issue
            .some_call(matching!((request) if **request == code_request(2)))
            .returns(Ok(ConnectCode::new("code-2")))
            .once(),
        BranchSandboxProviderMock::start_connect
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == connect(1)))
            .returns(Ok(()))
            .once(),
        BranchSandboxProviderMock::start_connect
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-2" && *request == connect(2)))
            .returns(Ok(()))
            .once(),
        BranchSandboxProviderMock::install
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == install()))
            .returns(Ok(InstallOutcome::Failed { exit_code: Some(1) }))
            .once(),
        BranchSandboxProviderMock::install
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-2" && *request == install()))
            .returns(Ok(InstallOutcome::TimedOut))
            .once(),
    ));

    let jobs = start_jobs(&fixture, &mocks, 4);
    until(&fixture, "the starts", || {
        sandboxes
            .iter()
            .all(|sandbox| fixture.row(*sandbox).state != "starting")
    })
    .await;
    jobs.stop().await;

    let rows = sandboxes.map(|sandbox| {
        let row = fixture.row(sandbox);
        (row.state, row.setup, row.end_cause)
    });
    let running = || ("running".to_owned(), "done".to_owned(), None);
    assert_eq!(rows, [running(), running()]);
}
