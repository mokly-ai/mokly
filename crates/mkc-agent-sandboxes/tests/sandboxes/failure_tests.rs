//! Starts that end their record with a cause, and jobs that give up after their attempts.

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
use uuid::Uuid;

use crate::support::clock::base;
use crate::support::database::{Fixture, GitHub, WORKSPACE, project};
use crate::support::records::Sandbox;
use crate::support::requests::{CLONE_TOKEN, checkout, code_request, connect, correlation};
use crate::support::workers::{start_jobs, until};

/// Whether each record ended and its destroy job is done.
fn settled(fixture: &Fixture, sandboxes: &[Sandbox]) -> bool {
    sandboxes.iter().all(|sandbox| {
        let row = fixture.row(*sandbox);
        row.state == "ended" && row.job.is_none()
    })
}

/// Assert the end cause of the record, and its one `sandbox` event in each session.
fn assert_ended(fixture: &Fixture, sandbox: Sandbox, cause: &str, event: SandboxEndCause) {
    assert_eq!(fixture.row(sandbox).end_cause.as_deref(), Some(cause));
    for session in sandbox.branch.sessions {
        assert_eq!(fixture.causes(session), [event], "{cause}");
    }
}

#[tokio::test(start_paused = true)]
async fn each_refusal_of_the_repository_access_rule_ends_the_start_with_its_cause() {
    let fixture = Fixture::new();
    let cases = [
        (
            2,
            GitHub::Unlinked,
            "no-repository",
            SandboxEndCause::NoRepository,
        ),
        (
            3,
            GitHub::NotSelected,
            "repository-not-selected",
            SandboxEndCause::RepositoryNotSelected,
        ),
        (
            4,
            GitHub::Suspended,
            "installation-suspended",
            SandboxEndCause::InstallationSuspended,
        ),
        (
            5,
            GitHub::Disconnected,
            "installation-disconnected",
            SandboxEndCause::InstallationDisconnected,
        ),
        (
            6,
            GitHub::Elsewhere,
            "installation-elsewhere",
            SandboxEndCause::InstallationElsewhere,
        ),
    ];
    let sandboxes = cases.map(|(number, github, _, _)| {
        let project = fixture.project(WORKSPACE, number, github);
        fixture.insert(fixture.branch(project, number), number, base())
    });
    let mocks = Unimock::new((
        BranchSandboxProviderMock::create
            .each_call(matching!(_))
            .answers(&|_, record| Ok(ProviderRef::new(format!("sbx-{}", record.id.as_u128() - 1000))))
            .n_times(5),
        BranchSandboxProviderMock::resume
            .each_call(matching!(_))
            .answers(&|_, _| Ok(ResumeOutcome::Running))
            .n_times(5),
        BranchSandboxProviderMock::destroy
            .each_call(matching!((sandbox) if ["sbx-2", "sbx-3", "sbx-4", "sbx-5", "sbx-6"].contains(&sandbox.as_str())))
            .answers(&|_, _| Ok(()))
            .n_times(5),
    ));

    let jobs = start_jobs(&fixture, &mocks, 8);
    until(&fixture, "the refused starts", || {
        settled(&fixture, &sandboxes)
    })
    .await;
    jobs.stop().await;

    for (sandbox, (_, _, cause, event)) in sandboxes.into_iter().zip(cases) {
        assert_ended(&fixture, sandbox, cause, event);
    }
}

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
        settled(&fixture, &sandboxes)
    })
    .await;
    jobs.stop().await;

    let [missing, clone, offline, unavailable] = sandboxes;
    assert_ended(
        &fixture,
        missing,
        "start-branch-missing",
        SandboxEndCause::StartBranchMissing,
    );
    assert_ended(
        &fixture,
        clone,
        "clone-failed",
        SandboxEndCause::CloneFailed,
    );
    assert_ended(
        &fixture,
        offline,
        "start-failed",
        SandboxEndCause::StartFailed,
    );
    assert_ended(
        &fixture,
        unavailable,
        "start-failed",
        SandboxEndCause::StartFailed,
    );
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
