//! The lost pass.

use mkc_agent_sandboxes::passes::service::SandboxPasses;
use mkc_branch_sandbox::outcome::ProviderState;
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use unimock::{MockFn, Unimock, matching};

use crate::support::clock::{base, time};
use crate::support::database::{Fixture, project};
use crate::support::workers::passes;

#[tokio::test(start_paused = true)]
async fn a_sandbox_offline_for_five_minutes_pauses_when_the_provider_paused_it_else_is_lost() {
    let fixture = Fixture::new();
    let [paused, gone, recent] = [1, 2, 3].map(|number| {
        let sandbox = fixture.insert(fixture.branch(project(1), number), number, base());
        fixture.make_running(sandbox);
        fixture.renewed(sandbox, time(300));
        sandbox
    });
    fixture.offline(paused, time(10), time(60));
    fixture.offline(gone, time(10), time(60));
    fixture.offline(recent, time(10), time(61));
    fixture.runtime.advance_to(time(360)).await;

    let mocks = Unimock::new((
        BranchSandboxProviderMock::inspect
            .some_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ProviderState::Paused)),
        BranchSandboxProviderMock::inspect
            .some_call(matching!((sandbox) if sandbox.as_str() == "sbx-2"))
            .returns(Ok(ProviderState::Gone)),
    ));
    passes(&fixture, &mocks).run_once().await;

    let rows = [paused, gone, recent].map(|sandbox| {
        let row = fixture.row(sandbox);
        (row.state, row.job, row.end_cause)
    });
    assert_eq!(
        rows,
        [
            ("paused".into(), Some("pause".into()), None),
            ("ended".into(), Some("destroy".into()), Some("lost".into())),
            ("running".into(), None, None),
        ]
    );
    for session in gone.branch.sessions {
        assert_eq!(fixture.causes(session), [SandboxEndCause::Lost]);
    }
    assert_eq!(fixture.causes(paused.branch.sessions[0]), []);
}
