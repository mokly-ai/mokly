//! The branch read's `sandbox` and the `sandbox` events of the session log.

use std::net::{Ipv4Addr, SocketAddr};

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_sandboxes::{BranchSandboxSetup, SandboxEndCause};
use mkc_store_interface::connect_link::{ConnectLink, ConnectPlatform, ServeSource, ServeState};
use mkc_store_interface::connect_socket::SocketClaim;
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

/// The first link of sandbox record `sandbox`, offline from its insert.
fn link(id: Uuid, sandbox: Uuid, branch: &str) -> ConnectLink {
    ConnectLink {
        id,
        sandbox_id: sandbox,
        project_id: PROJECT,
        branch: branch.into(),
        token_hash: format!("{:064x}", id.as_u128()),
        link_version: 1,
        mokly_version: "0.27.0".into(),
        platform: ConnectPlatform::Linux,
        machine_label: sandbox.to_string(),
        checkout_id: "checkout-1".into(),
        head_sha: "a".repeat(40),
        checkout_branch: Some(branch.into()),
        created_at: now(),
    }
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
            json!({"state": "starting", "step": step, "link": null}),
            "{setup:?}"
        );
    }
    write(&fixture, |queries| {
        queries.finish_agent_sandbox_job(record, job)
    });
    assert_eq!(
        read().await,
        json!({"state": "running", "step": null, "link": null})
    );
    let link_id = Uuid::from_u128(906);
    let name = created["branch"]["name"].as_str().unwrap();
    write(&fixture, |queries| {
        queries.insert_connect_link(&link(link_id, record, name))?;
        Ok(true)
    });
    let offline = json!({"id": link_id, "online": false, "serve": null});
    assert_eq!(
        read().await,
        json!({"state": "running", "step": null, "link": offline})
    );
    let replica_id = Uuid::from_u128(909);
    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, 8090));
    let mut claim = None;
    write(&fixture, |queries| {
        claim = queries.claim_connect_socket(link_id, replica_id, address, at)?;
        Ok(claim.is_some())
    });
    let claim = SocketClaim {
        link_id,
        replica_id,
        since: claim.unwrap(),
    };
    for (serve, wire) in [
        (ServeState::Starting, "starting"),
        (
            ServeState::Ready {
                source: ServeSource::Checkout,
                version: "1.2.3".into(),
            },
            "ready",
        ),
        (
            ServeState::Stopped {
                retry_in_seconds: 0,
            },
            "stopped",
        ),
    ] {
        write(&fixture, |queries| {
            queries.record_connect_serve(claim, &serve)
        });
        assert_eq!(
            read().await["link"],
            json!({"id": link_id, "online": true, "serve": wire})
        );
    }
    write(&fixture, |queries| {
        queries.release_connect_socket(claim, at, &Default::default())
    });

    write(&fixture, |queries| {
        queries.pause_agent_branch_sandbox(record, at, Uuid::from_u128(904))
    });
    assert_eq!(
        read().await,
        json!({"state": "paused", "step": null, "link": {"id": link_id, "online": false, "serve": "stopped"}})
    );

    let ended: DateTime<Utc> = ENDED.parse().unwrap();
    let cause = SandboxEndCause::InstallationSuspended;
    write(&fixture, |queries| {
        queries.end_agent_branch_sandbox(record, ended, cause, Uuid::from_u128(905))?;
        Ok(queries.append_agent_sandbox_events(id(&created["branch"]["id"]), ended, cause)? == 1)
    });
    assert_eq!(
        read().await,
        json!({"state": "lost", "step": null, "link": null}),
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
