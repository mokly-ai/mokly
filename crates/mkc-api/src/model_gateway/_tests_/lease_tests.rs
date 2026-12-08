//! The rotation right of a GitHub login across two replicas over one schema.

#![allow(clippy::unwrap_used, clippy::panic)]

use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::{DateTime, TimeDelta, Utc};
use diesel::prelude::*;
use mkc_db::schema::github_identity::github_user_tokens;
use runner_sidecar::logins::{LoginId, LoginRefusal, LoginStore, LoginStoreError};
use tokio::sync::mpsc::UnboundedReceiver;
use uuid::Uuid;

use crate::agent_sessions::tests::support::{Fixture, Reader};
use crate::model_gateway::login_store::PostgresLoginStore;

use super::grants::{holder_runtime, keep_grant, login_store, tokens};
use super::observed_store::ObservedStore;
use super::support::{gateway_fixture, key_ring};

const FIRST: Uuid = Uuid::from_u128(0xf1);
const SECOND: Uuid = Uuid::from_u128(0xf2);
/// A grant ID that names no row.
const ABSENT: Uuid = Uuid::from_u128(0xab5e);

fn now() -> DateTime<Utc> {
    "2026-12-08T12:00:00Z".parse().unwrap()
}

fn grant(fixture: &Fixture) -> (Uuid, LoginId) {
    let fresh = tokens("ghu_fresh", "ghr_fresh", now() + TimeDelta::hours(8));
    let grant = keep_grant(fixture, Reader::Owner, &fresh, now());
    (grant, LoginId::GitHub(grant.to_string()))
}

fn lease_holder(fixture: &Fixture, grant: Uuid) -> Option<Uuid> {
    github_user_tokens::table
        .find(grant)
        .select(github_user_tokens::lease_holder)
        .first(&mut fixture.connection())
        .unwrap()
}

/// Wait for two more transactions: a take that failed, and the next take.
async fn second_take(transactions: &mut UnboundedReceiver<()>) {
    transactions.recv().await.unwrap();
    transactions.recv().await.unwrap();
}

#[tokio::test]
async fn a_second_replica_waits_for_the_right_until_the_first_drops_it() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let (grant, id) = grant(&fixture);
    let first = login_store(fixture.store.clone(), holder_runtime(FIRST, now()));
    let (observed, mut transactions) = ObservedStore::new(fixture.store.clone());
    let second = Arc::new(login_store(observed, holder_runtime(SECOND, now())));
    let held = first.lock_tokens(&id).await.unwrap();
    let events = Arc::new(Mutex::new(Vec::new()));
    let mut waiter = tokio::spawn({
        let (second, id, events) = (second.clone(), id.clone(), events.clone());
        async move {
            let lock = second.lock_tokens(&id).await;
            events.lock().unwrap().push("taken");
            lock
        }
    });

    tokio::select! {
        () = second_take(&mut transactions) => {}
        _ = &mut waiter => panic!("the second replica took the right while the first held it"),
    }
    events.lock().unwrap().push("waiting");
    assert_eq!(lease_holder(&fixture, grant), Some(FIRST));
    drop(held);

    let lock = waiter.await.unwrap();
    assert!(lock.is_ok(), "the second replica gets the right");
    assert_eq!(*events.lock().unwrap(), ["waiting", "taken"]);
    assert_eq!(lease_holder(&fixture, grant), Some(SECOND));
}

#[tokio::test]
async fn a_lease_past_its_end_is_taken_at_the_first_take_and_its_old_holder_releases_nothing() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let (grant, id) = grant(&fixture);
    let (first_store, mut first_transactions) = ObservedStore::new(fixture.store.clone());
    let first = login_store(first_store, holder_runtime(FIRST, now()));
    let held = first.lock_tokens(&id).await.unwrap();
    first_transactions.recv().await.unwrap();
    diesel::update(github_user_tokens::table.find(grant))
        .set(github_user_tokens::lease_until.eq(now() - TimeDelta::seconds(1)))
        .execute(&mut fixture.connection())
        .unwrap();
    let (observed, mut transactions) = ObservedStore::new(fixture.store.clone());
    let store = login_store(observed, holder_runtime(SECOND, now()));

    let lock = tokio::select! {
        lock = store.lock_tokens(&id) => lock,
        () = second_take(&mut transactions) => panic!("the first take left the expired lease"),
    };

    assert!(lock.is_ok(), "the replica gets the right");
    assert_eq!(lease_holder(&fixture, grant), Some(SECOND));
    drop(held);
    first_transactions.recv().await.unwrap();
    assert_eq!(
        lease_holder(&fixture, grant),
        Some(SECOND),
        "the old holder's release keeps the new lease"
    );
}

#[tokio::test]
async fn a_wait_for_a_login_that_is_gone_is_superseded_at_the_first_take() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let (_, marked) = grant(&fixture);
    let marking = login_store(fixture.store.clone(), holder_runtime(FIRST, now()));
    marking
        .login_refused(&marked, LoginRefusal::RefreshRefused)
        .await
        .unwrap();
    let fresh = tokens("ghu_fresh", "ghr_fresh", now() + TimeDelta::hours(8));
    let present = keep_grant(&fixture, Reader::Admin, &fresh, now());
    let cases = [
        ("an absent grant", true, LoginId::GitHub(ABSENT.to_string())),
        ("a marked grant", true, marked),
        (
            "a store with no GitHub settings",
            false,
            LoginId::GitHub(present.to_string()),
        ),
        (
            "an ID that is not a UUID",
            true,
            LoginId::GitHub("not-a-grant-id".into()),
        ),
    ];
    for (case, settings, id) in cases {
        let (observed, mut transactions) = ObservedStore::new(fixture.store.clone());
        let runtime = holder_runtime(SECOND, now());
        let store = if settings {
            login_store(observed, runtime)
        } else {
            PostgresLoginStore::new(observed, key_ring(), runtime, None)
        };

        let lock = tokio::select! {
            lock = store.lock_tokens(&id) => lock,
            () = second_take(&mut transactions) => panic!("{case}: the wait took again"),
        };

        assert!(matches!(lock, Err(LoginStoreError::Superseded)), "{case}");
    }
    assert_eq!(lease_holder(&fixture, present), None, "the present grant");
}

#[tokio::test]
async fn a_dropped_wait_gives_back_the_lease_that_it_took() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let (grant, id) = grant(&fixture);
    let (observed, mut transactions) = ObservedStore::new(fixture.store.clone());
    let held_after_commit = observed.hold_next();
    let store = Arc::new(login_store(observed, holder_runtime(SECOND, now())));
    let waiter = tokio::spawn({
        let (store, id) = (store.clone(), id.clone());
        async move { store.lock_tokens(&id).await.is_ok() }
    });
    transactions.recv().await.unwrap();
    assert_eq!(
        lease_holder(&fixture, grant),
        Some(SECOND),
        "the take committed"
    );

    waiter.abort();
    assert!(waiter.await.unwrap_err().is_cancelled());
    held_after_commit.send(()).unwrap();

    let release = tokio::time::timeout(Duration::from_secs(10), transactions.recv()).await;
    assert!(release.is_ok(), "the dropped wait gives the lease back");
    assert_eq!(lease_holder(&fixture, grant), None);
}
