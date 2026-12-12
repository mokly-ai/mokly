//! The reconciler of the provider inventory.

use mkc_agent_sandboxes::reconciler::SandboxReconciler;
use mkc_branch_sandbox::outcome::{InventoryEntry, ProviderState};
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use sandbox_interface::ProviderRef;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::support::clock::{base, time};
use crate::support::database::{Fixture, project};
use crate::support::records::{operation_id, sandbox_id};
use crate::support::workers::reconciler;

/// The inventory entry of record `number`, made by `operation`.
fn entry(number: u128, operation: Option<Uuid>, state: ProviderState) -> InventoryEntry {
    InventoryEntry {
        record_id: Some(sandbox_id(number)),
        create_operation_id: operation,
        provider_ref: ProviderRef::new(format!("sbx-{number}")),
        state,
    }
}

#[tokio::test(start_paused = true)]
async fn the_reconciler_destroys_each_sandbox_that_no_record_holds_and_pauses_a_paused_one() {
    let fixture = Fixture::new();
    let [running, ended, replaced, paused, idle, pending] = [1, 2, 3, 6, 7, 8].map(|number| {
        let sandbox = fixture.insert(fixture.branch(project(1), number), number, time(-600));
        fixture.make_running(sandbox);
        sandbox
    });
    fixture.write(|queries| {
        let lost = SandboxEndCause::Lost;
        queries.end_agent_branch_sandbox(ended.id, base(), lost, Uuid::from_u128(9002))
    });
    for (sandbox, job) in [(paused, 9006), (idle, 9007)] {
        fixture.pause(sandbox, time(-60), Uuid::from_u128(job));
        fixture.finish(sandbox, Uuid::from_u128(job));
    }
    fixture.pause(pending, time(-60), Uuid::from_u128(9008));
    let inventory = vec![
        entry(1, Some(operation_id(1)), ProviderState::Running),
        entry(2, Some(operation_id(2)), ProviderState::Running),
        entry(3, Some(Uuid::from_u128(2999)), ProviderState::Running),
        entry(4, Some(operation_id(4)), ProviderState::Running),
        InventoryEntry {
            record_id: None,
            create_operation_id: None,
            provider_ref: ProviderRef::new("sbx-5"),
            state: ProviderState::Paused,
        },
        entry(6, Some(operation_id(6)), ProviderState::Running),
        entry(7, Some(operation_id(7)), ProviderState::Paused),
        entry(8, Some(operation_id(8)), ProviderState::Running),
    ];
    let mocks = Unimock::new((
        BranchSandboxProviderMock::inventory
            .next_call(matching!())
            .returns(Ok(inventory)),
        BranchSandboxProviderMock::destroy
            .each_call(matching!((sandbox) if ["sbx-2", "sbx-3", "sbx-4", "sbx-5"].contains(&sandbox.as_str())))
            .answers(&|_, _| Ok(()))
            .n_times(4),
        BranchSandboxProviderMock::pause
            .some_call(matching!((sandbox) if sandbox.as_str() == "sbx-6"))
            .returns(Ok(())),
    ));

    let destroyed = reconciler(&fixture, &mocks).reconcile().await.unwrap();

    assert_eq!(destroyed, 4);
    let states = [running, replaced, idle].map(|sandbox| fixture.row(sandbox).state);
    assert_eq!(states, ["running", "running", "paused"]);
    let row = fixture.row(pending);
    assert_eq!(
        (row.state.as_str(), row.job.as_deref()),
        ("paused", Some("pause")),
        "the pending pause job pauses the sandbox"
    );
}
