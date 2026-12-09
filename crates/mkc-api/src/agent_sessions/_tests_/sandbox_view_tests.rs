//! The branch read's `sandbox` and the `sandbox` events of the session log.

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_sandboxes::{BranchSandboxSetup, SandboxEndCause};
use mkc_store_interface::error::Result;
use mkc_store_interface::store::{Callback, Queries};
use serde_json::{Value, json};
use uuid::Uuid;

use super::fixture_records::{id, now};
use super::support::{Fixture, PROJECT, Reader, branch, get, one};

const ENDED: &str = "2026-12-03T12:05:00Z";

fn write(fixture: &Fixture, mut work: impl FnMut(&mut dyn Queries) -> Result<bool>) {
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            assert!(work(queries)?);
            Ok(())
        }))
        .unwrap();
}

#[tokio::test]
async fn the_branch_read_shows_the_sandbox_and_the_log_shows_its_end() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let created = fixture
        .create_branch(PROJECT, Reader::Member, "main", "First message")
        .await;
    let path = branch(PROJECT, &created["branch"]["id"]);
    let read = async || {
        fixture
            .response(get(Some(Reader::Reviewer), &path), 200)
            .await["sandbox"]
            .clone()
    };
    let start = fixture.sandbox(id(&created["branch"]["id"])).unwrap();
    let (record, job) = (start.id, start.job.unwrap().id);
    let at = now();
    for (setup, step) in [
        (BranchSandboxSetup::Cloning, json!("cloning")),
        (
            BranchSandboxSetup::StartingScreens,
            json!("starting-screens"),
        ),
        (BranchSandboxSetup::Installing, json!("installing")),
        (BranchSandboxSetup::Done, Value::Null),
    ] {
        write(&fixture, |queries| {
            queries.set_agent_sandbox_setup(record, job, setup)
        });
        assert_eq!(
            read().await,
            json!({"state": "starting", "step": step}),
            "{setup:?}"
        );
    }
    write(&fixture, |queries| {
        queries.finish_agent_sandbox_job(record, job)
    });
    assert_eq!(read().await, json!({"state": "running", "step": null}));
    write(&fixture, |queries| {
        queries.pause_agent_branch_sandbox(record, at, Uuid::from_u128(904))
    });
    assert_eq!(read().await, json!({"state": "paused", "step": null}));

    let ended: DateTime<Utc> = ENDED.parse().unwrap();
    let cause = SandboxEndCause::InstallationSuspended;
    write(&fixture, |queries| {
        queries.end_agent_branch_sandbox(record, ended, cause, Uuid::from_u128(905))?;
        Ok(queries.append_agent_sandbox_events(id(&created["branch"]["id"]), ended, cause)? == 1)
    });
    assert_eq!(
        read().await,
        json!({"state": "lost", "step": null}),
        "ended"
    );
    let events = format!("{}/events?after=1", one(PROJECT, &created["session"]));
    assert_eq!(
        fixture
            .response(get(Some(Reader::Reviewer), &events), 200)
            .await,
        json!({"items": [{
            "kind": "sandbox", "sequence": 2, "createdAt": ENDED, "cause": "installation-suspended",
        }], "nextCursor": null})
    );
}
