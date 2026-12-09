//! The meter of the sandbox time, with the real entitlements.

use chrono::{DateTime, Utc};
use mkc_agent_sandboxes::passes::service::SandboxPasses;
use unimock::Unimock;
use uuid::Uuid;

use crate::support::clock::{base, millis, time};
use crate::support::database::{Fixture, GitHub, OTHER_WORKSPACE, WORKSPACE, project};
use crate::support::reads::LedgerEntry;
use crate::support::records::interval_id;
use crate::support::workers::passes;

/// The ledger entry of the part of interval `interval` that starts at its mark `mark`.
fn part(interval: Uuid, mark: DateTime<Utc>, seconds: i64) -> LedgerEntry {
    LedgerEntry {
        interval: Uuid::new_v5(&interval, &mark.timestamp_micros().to_be_bytes()),
        at: mark,
        seconds,
    }
}

#[tokio::test(start_paused = true)]
async fn each_pass_charges_the_whole_seconds_since_the_mark_and_a_pause_charges_the_rest() {
    let fixture = Fixture::new();
    let sandbox = fixture.insert(fixture.branch(project(1), 1), 1, millis(250));
    fixture.make_running(sandbox);
    fixture.renewed(sandbox, millis(250));
    let mocks = Unimock::new(());
    let passes = passes(&fixture, &mocks);

    fixture.runtime.advance_to(millis(90_750)).await;
    passes.run_once().await;
    fixture.runtime.advance_to(millis(150_900)).await;
    passes.run_once().await;
    fixture.pause(sandbox, millis(170_600), Uuid::from_u128(9001));
    fixture.runtime.advance_to(time(200)).await;
    passes.run_once().await;
    fixture.runtime.advance_to(time(260)).await;
    passes.run_once().await;

    let interval = interval_id(1);
    assert_eq!(
        fixture.ledger(WORKSPACE),
        [
            part(interval, millis(250), 90),
            part(interval, millis(90_250), 60),
            part(interval, millis(150_250), 20),
        ]
    );
}

#[tokio::test(start_paused = true)]
async fn a_charge_that_spends_the_pool_pauses_every_unpaused_sandbox_of_the_workspace() {
    let fixture = Fixture::new();
    let running = fixture.insert(fixture.branch(project(1), 1), 1, time(-18_000));
    fixture.make_running(running);
    let starting = fixture.insert(fixture.branch(project(1), 2), 2, time(-60));
    let other = fixture.project(OTHER_WORKSPACE, 9, GitHub::Connected);
    let elsewhere = fixture.insert(fixture.branch(other, 3), 3, time(-120));
    fixture.make_running(elsewhere);
    for sandbox in [running, elsewhere] {
        fixture.renewed(sandbox, base());
        fixture.read_by_a_reader(sandbox, base());
    }
    let mocks = Unimock::new(());

    passes(&fixture, &mocks).run_once().await;

    let rows = [running, starting, elsewhere].map(|sandbox| {
        let row = fixture.row(sandbox);
        (row.state, row.job)
    });
    let paused = || ("paused".to_owned(), Some("pause".to_owned()));
    assert_eq!(rows, [paused(), paused(), ("running".into(), None)]);
    assert_eq!(
        fixture.ledger(WORKSPACE),
        [
            part(interval_id(1), time(-18_000), 18_000),
            part(interval_id(2), time(-60), 60),
        ]
    );
}
