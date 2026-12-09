//! Starts that a failed step after the repository access rule ends with its cause.

use mkc_agent_sandboxes::codes::ConnectCodeIssuerMock;
use mkc_branch_sandbox::error::Error;
use mkc_branch_sandbox::outcome::{
    CheckoutOutcome, CheckoutSource, CheckoutStep, InstallOutcome, ResumeOutcome,
};
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_branch_sandbox::request::ConnectCode;
use mkc_github_interface::credentials::{Secret, TokensMock};
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use sandbox_interface::ProviderRef;
use unimock::{MockFn, Unimock, matching};

use crate::support::clock::base;
use crate::support::database::{Fixture, project};
use crate::support::requests::{
    CLONE_TOKEN, checkout, code_request, connect, correlation, install,
};
use crate::support::workers::{start_jobs, until};

#[tokio::test(start_paused = true)]
async fn a_start_that_fails_after_the_access_rule_ends_with_its_cause() {
    let fixture = Fixture::new();
    let sandboxes = [1, 2, 3, 4]
        .map(|number| fixture.insert(fixture.branch(project(1), number), number, base()));
    let mocks = Unimock::new((
        BranchSandboxProviderMock::create
            .each_call(matching!((record) if *record != correlation(4, 1)))
            .answers(&|_, record| Ok(ProviderRef::new(format!("sbx-{}", record.id.as_u128() - 1000))))
            .n_times(3),
        BranchSandboxProviderMock::create
            .each_call(matching!((record) if *record == correlation(4, 1)))
            .answers(&|_, _| Err(Error::Unavailable))
            .n_times(3),
        BranchSandboxProviderMock::resume
            .each_call(matching!(_))
            .answers(&|_, _| Ok(ResumeOutcome::Running))
            .n_times(3),
        TokensMock::repository_read
            .each_call(matching!(41, 141))
            .answers(&|_, _, _| Ok(Secret::new(CLONE_TOKEN.into())))
            .n_times(3),
        BranchSandboxProviderMock::check_out
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-1" && *request == checkout(1)))
            .returns(Ok(CheckoutOutcome::StartBranchMissing)),
        BranchSandboxProviderMock::check_out
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-2" && *request == checkout(2)))
            .returns(Ok(CheckoutOutcome::Failed {
                step: CheckoutStep::Clone,
                exit_code: Some(128),
            })),
        BranchSandboxProviderMock::check_out
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-3" && *request == checkout(3)))
            .returns(Ok(CheckoutOutcome::CheckedOut {
                source: CheckoutSource::StartBranch,
            })),
        ConnectCodeIssuerMock::issue
            .some_call(matching!((request) if **request == code_request(3)))
            .returns(Ok(ConnectCode::new("code-3"))),
        BranchSandboxProviderMock::start_connect
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-3" && *request == connect(3)))
            .returns(Ok(())),
        BranchSandboxProviderMock::install
            .some_call(matching!((sandbox, _) if sandbox.as_str() == "sbx-3"))
            .returns(Ok(InstallOutcome::Installed)),
        BranchSandboxProviderMock::destroy
            .each_call(matching!((sandbox) if ["sbx-1", "sbx-2", "sbx-3"].contains(&sandbox.as_str())))
            .answers(&|_, _| Ok(()))
            .n_times(3),
        BranchSandboxProviderMock::find
            .some_call(matching!((record) if *record == correlation(4, 1)))
            .returns(Ok(None)),
    ));

    let jobs = start_jobs(&fixture, &mocks, 8);
    until(&fixture, "the failed starts", || {
        fixture.settled(&sandboxes)
    })
    .await;
    jobs.stop().await;

    let [missing, clone, offline, unavailable] = sandboxes;
    fixture.assert_ended(
        missing,
        "start-branch-missing",
        SandboxEndCause::StartBranchMissing,
    );
    fixture.assert_ended(clone, "clone-failed", SandboxEndCause::CloneFailed);
    fixture.assert_ended(offline, "start-failed", SandboxEndCause::StartFailed);
    fixture.assert_ended(unavailable, "start-failed", SandboxEndCause::StartFailed);
}

/// Each record's sandbox is gone at another step: at the claim's resume, at the check out, and
/// at the install. Each provider call runs once, so a second attempt fails the test, and the link
/// of each record is online, so a start that went on would run.
#[tokio::test(start_paused = true)]
async fn a_sandbox_that_is_gone_during_a_start_ends_it_at_once_with_start_failed() {
    let fixture = Fixture::new();
    let sandboxes = [1, 2, 3].map(|number| {
        let sandbox = fixture.insert(fixture.branch(project(1), number), number, base());
        fixture.online(sandbox, base());
        sandbox
    });
    let mocks = Unimock::new((
        BranchSandboxProviderMock::create
            .each_call(matching!(_))
            .answers(&|_, record| Ok(ProviderRef::new(format!("sbx-{}", record.id.as_u128() - 1000))))
            .n_times(3),
        BranchSandboxProviderMock::resume
            .some_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ResumeOutcome::Gone))
            .once(),
        BranchSandboxProviderMock::resume
            .each_call(matching!((sandbox) if ["sbx-2", "sbx-3"].contains(&sandbox.as_str())))
            .answers(&|_, _| Ok(ResumeOutcome::Running))
            .n_times(2),
        TokensMock::repository_read
            .each_call(matching!(41, 141))
            .answers(&|_, _, _| Ok(Secret::new(CLONE_TOKEN.into())))
            .n_times(2),
        BranchSandboxProviderMock::check_out
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-2" && *request == checkout(2)))
            .returns(Err(Error::Gone))
            .once(),
        BranchSandboxProviderMock::check_out
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-3" && *request == checkout(3)))
            .returns(Ok(CheckoutOutcome::CheckedOut {
                source: CheckoutSource::StartBranch,
            }))
            .once(),
        ConnectCodeIssuerMock::issue
            .some_call(matching!((request) if **request == code_request(3)))
            .returns(Ok(ConnectCode::new("code-3")))
            .once(),
        BranchSandboxProviderMock::start_connect
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-3" && *request == connect(3)))
            .returns(Ok(()))
            .once(),
        BranchSandboxProviderMock::install
            .some_call(matching!((sandbox, request) if sandbox.as_str() == "sbx-3" && *request == install()))
            .returns(Err(Error::Gone))
            .once(),
        BranchSandboxProviderMock::destroy
            .each_call(matching!((sandbox) if ["sbx-1", "sbx-2", "sbx-3"].contains(&sandbox.as_str())))
            .answers(&|_, _| Ok(()))
            .n_times(3),
    ));

    let jobs = start_jobs(&fixture, &mocks, 8);
    until(&fixture, "the gone starts", || fixture.settled(&sandboxes)).await;
    jobs.stop().await;

    for sandbox in sandboxes {
        fixture.assert_ended(sandbox, "start-failed", SandboxEndCause::StartFailed);
    }
}
