//! The renewal list of the login store over Postgres.

#![allow(clippy::unwrap_used)]

use chrono::{DateTime, TimeDelta, Utc};
use runner_sidecar::logins::{LoginId, LoginRefusal, LoginStore};
use uuid::Uuid;

use crate::agent_sessions::tests::support::Reader;
use crate::model_gateway::login_store::PostgresLoginStore;

use super::grants::{holder_runtime, keep_grant, login_store, tokens};
use super::support::{gateway_fixture, key_ring};

const HOLDER: Uuid = Uuid::from_u128(0xf1);

fn now() -> DateTime<Utc> {
    "2026-12-08T12:00:00Z".parse().unwrap()
}

fn names(ids: Vec<LoginId>) -> Vec<String> {
    ids.into_iter()
        .map(|id| match id {
            LoginId::GitHub(id) => format!("github:{id}"),
            LoginId::Model(id) => format!("model:{id}"),
        })
        .collect()
}

#[tokio::test]
async fn the_renewal_list_names_the_unmarked_grants_older_than_thirty_days() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let grant = tokens("ghu_idle", "ghr_idle", now() - TimeDelta::days(20));
    let thirty_days = now() - TimeDelta::days(30);
    keep_grant(&fixture, Reader::Owner, &grant, thirty_days);
    let older = keep_grant(
        &fixture,
        Reader::Admin,
        &grant,
        thirty_days - TimeDelta::seconds(1),
    );
    let marked = keep_grant(
        &fixture,
        Reader::Member,
        &grant,
        now() - TimeDelta::days(40),
    );
    keep_grant(
        &fixture,
        Reader::Reviewer,
        &grant,
        now() - TimeDelta::days(1),
    );
    let store = login_store(fixture.store.clone(), holder_runtime(HOLDER, now()));
    let id = LoginId::GitHub(marked.to_string());
    store
        .login_refused(&id, LoginRefusal::RefreshRefused)
        .await
        .unwrap();

    let renewable = store.renewable_logins().await.unwrap();

    assert_eq!(names(renewable), [format!("github:{older}")]);
    let runtime = holder_runtime(HOLDER, now());
    let without_github = PostgresLoginStore::new(fixture.store.clone(), key_ring(), runtime, None);
    let renewable = without_github.renewable_logins().await.unwrap();
    assert_eq!(
        names(renewable),
        Vec::<String>::new(),
        "an API without GitHub settings"
    );
}
