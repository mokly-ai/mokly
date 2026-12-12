//! Starts that the repository access rule or GitHub refuses: each ends at once with its cause.

use mkc_branch_sandbox::outcome::ResumeOutcome;
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_github_interface::credentials::TokensMock;
use mkc_github_interface::error::Error;
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use sandbox_interface::ProviderRef;
use unimock::{MockFn, Unimock, matching};

use crate::support::clock::base;
use crate::support::database::{Fixture, GitHub, WORKSPACE, project};
use crate::support::requests::correlation;
use crate::support::workers::{start_jobs, until};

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
        fixture.settled(&sandboxes)
    })
    .await;
    jobs.stop().await;

    for (sandbox, (_, _, cause, event)) in sandboxes.into_iter().zip(cases) {
        fixture.assert_ended(sandbox, cause, event);
    }
}

#[tokio::test(start_paused = true)]
async fn a_clone_token_that_github_refuses_ends_the_start_at_once_with_clone_failed() {
    let fixture = Fixture::new();
    let sandbox = fixture.insert(fixture.branch(project(1), 1), 1, base());
    let mocks = Unimock::new((
        BranchSandboxProviderMock::create
            .next_call(matching!((record) if *record == correlation(1, 1)))
            .returns(Ok(ProviderRef::new("sbx-1"))),
        BranchSandboxProviderMock::resume
            .next_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ResumeOutcome::Running)),
        TokensMock::repository_read
            .next_call(matching!(41, 141))
            .returns(Err(Error::Forbidden)),
        BranchSandboxProviderMock::destroy
            .next_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(())),
    ));

    let jobs = start_jobs(&fixture, &mocks, 4);
    until(&fixture, "the refused clone", || {
        fixture.settled(&[sandbox])
    })
    .await;
    jobs.stop().await;

    fixture.assert_ended(sandbox, "clone-failed", SandboxEndCause::CloneFailed);
}
