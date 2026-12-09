//! The renewal pass of the provider timeout.

use mkc_agent_sandboxes::passes::service::SandboxPasses;
use mkc_branch_sandbox::outcome::ResumeOutcome;
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_store_interface::agent_sandboxes::{BranchSandboxSetup, SandboxEndCause};
use unimock::{MockFn, Unimock, matching};

use crate::support::clock::{base, time};
use crate::support::database::{Fixture, project};
use crate::support::workers::passes;

#[tokio::test(start_paused = true)]
async fn the_renewal_pass_resumes_each_running_sandbox_due_and_ends_a_gone_one_as_lost() {
    let fixture = Fixture::new();
    let [due, gone, starting, recent] = [1, 2, 3, 4]
        .map(|number| fixture.insert(fixture.branch(project(1), number), number, base()));
    for sandbox in [due, gone, recent] {
        fixture.make_running(sandbox);
    }
    fixture.set_up(starting, BranchSandboxSetup::Cloning);
    fixture.renewed(recent, time(60));
    fixture.runtime.advance_to(time(299)).await;

    let mocks = Unimock::new((
        BranchSandboxProviderMock::resume
            .some_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ResumeOutcome::Running)),
        BranchSandboxProviderMock::resume
            .some_call(matching!((sandbox) if sandbox.as_str() == "sbx-2"))
            .returns(Ok(ResumeOutcome::Gone)),
    ));
    passes(&fixture, &mocks).run_once().await;

    let rows = [due, gone, starting, recent].map(|sandbox| {
        let row = fixture.row(sandbox);
        (row.state, row.end_cause, row.renewed_at)
    });
    assert_eq!(
        rows,
        [
            ("running".into(), None, Some(time(299))),
            ("ended".into(), Some("lost".into()), None),
            ("starting".into(), None, None),
            ("running".into(), None, Some(time(60))),
        ]
    );
    for session in gone.branch.sessions {
        assert_eq!(fixture.causes(session), [SandboxEndCause::Lost]);
    }
}
