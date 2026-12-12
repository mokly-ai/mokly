//! The compare-and-write save of a GitHub login's rotation right over Postgres.

#![allow(clippy::unwrap_used)]

use chrono::{DateTime, TimeDelta, Utc};
use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use mkc_db::schema::github_identity::github_user_tokens;
use runner_sidecar::logins::{
    LoginId, LoginRefusal, LoginStore, LoginStoreError, TokenLock, Tokens,
};
use uuid::Uuid;

use crate::agent_sessions::tests::support::{Fixture, Reader};

use super::grants::{exposed, holder_runtime, keep_grant, login_store, stored_tokens, tokens};
use super::support::gateway_fixture;

const HOLDER: Uuid = Uuid::from_u128(0xf1);
const OTHER_HOLDER: Uuid = Uuid::from_u128(0xf2);

fn kept_at() -> DateTime<Utc> {
    "2026-12-01T12:00:00Z".parse().unwrap()
}

fn now() -> DateTime<Utc> {
    "2026-12-08T12:00:00Z".parse().unwrap()
}

fn old() -> Tokens {
    tokens("ghu_old", "ghr_old", kept_at() + TimeDelta::hours(8))
}

fn new() -> Tokens {
    tokens("ghu_new", "ghr_new", now() + TimeDelta::hours(8))
}

/// Keep the old tokens as the owner's grant, and take its rotation right.
async fn locked(fixture: &Fixture) -> (Uuid, Box<dyn TokenLock>) {
    let grant = keep_grant(fixture, Reader::Owner, &old(), kept_at());
    let store = login_store(fixture.store.clone(), holder_runtime(HOLDER, now()));
    let lock = store
        .lock_tokens(&LoginId::GitHub(grant.to_string()))
        .await
        .unwrap();
    (grant, lock)
}

/// The sealed tokens of the grant `id`, with their key ID and save time.
fn sealed(fixture: &Fixture, grant: Uuid) -> (String, Vec<u8>, DateTime<Utc>) {
    github_user_tokens::table
        .find(grant)
        .select((
            github_user_tokens::secret_key_id,
            github_user_tokens::secret,
            github_user_tokens::saved_at,
        ))
        .first(&mut fixture.connection())
        .unwrap()
}

fn row(fixture: &Fixture, grant: Uuid) -> (DateTime<Utc>, Option<Uuid>) {
    github_user_tokens::table
        .find(grant)
        .select((
            github_user_tokens::saved_at,
            github_user_tokens::lease_holder,
        ))
        .first(&mut fixture.connection())
        .unwrap()
}

#[tokio::test]
async fn a_save_after_a_failed_attempt_writes_the_new_tokens_and_keeps_the_right() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let (grant, mut lock) = locked(&fixture).await;
    let hide = "ALTER TABLE github_user_tokens RENAME TO hidden_github_user_tokens";
    fixture.connection().batch_execute(hide).unwrap();
    let failed = lock.save(&old(), &new()).await;
    let show = "ALTER TABLE hidden_github_user_tokens RENAME TO github_user_tokens";
    fixture.connection().batch_execute(show).unwrap();
    assert!(matches!(failed, Err(LoginStoreError::Unavailable)));

    let saved = lock.save(&old(), &new()).await;

    assert!(matches!(saved, Ok(())));
    let stored = stored_tokens(&fixture, grant).unwrap();
    assert_eq!(exposed(&stored), exposed(&new()));
    assert_eq!(row(&fixture, grant), (now(), Some(HOLDER)));
}

#[tokio::test]
async fn a_save_is_superseded_and_writes_nothing_when_the_grant_changed() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let other = tokens("ghu_other", "ghr_other", kept_at() + TimeDelta::hours(8));
    let (grant, mut lock) = locked(&fixture).await;
    let saved = lock.save(&other, &new()).await;
    assert!(
        matches!(saved, Err(LoginStoreError::Superseded)),
        "other expected tokens"
    );
    assert_eq!(
        exposed(&stored_tokens(&fixture, grant).unwrap()),
        exposed(&old())
    );

    let (grant, mut lock) = locked(&fixture).await;
    let signed_in = keep_grant(&fixture, Reader::Owner, &other, now());
    let saved = lock.save(&old(), &new()).await;
    assert!(
        matches!(saved, Err(LoginStoreError::Superseded)),
        "a new sign-in"
    );
    assert_eq!(stored_tokens(&fixture, grant).as_ref().map(exposed), None);
    assert_eq!(
        exposed(&stored_tokens(&fixture, signed_in).unwrap()),
        exposed(&other)
    );

    let (grant, mut lock) = locked(&fixture).await;
    let store = login_store(fixture.store.clone(), holder_runtime(HOLDER, now()));
    let id = LoginId::GitHub(grant.to_string());
    store
        .login_refused(&id, LoginRefusal::RefreshRefused)
        .await
        .unwrap();
    let saved = lock.save(&old(), &new()).await;
    assert!(
        matches!(saved, Err(LoginStoreError::Superseded)),
        "a refusal mark"
    );
    assert_eq!(
        exposed(&stored_tokens(&fixture, grant).unwrap()),
        exposed(&old())
    );

    let (grant, mut lock) = locked(&fixture).await;
    diesel::update(github_user_tokens::table.find(grant))
        .set(github_user_tokens::lease_holder.eq(OTHER_HOLDER))
        .execute(&mut fixture.connection())
        .unwrap();
    let saved = lock.save(&old(), &new()).await;
    assert!(
        matches!(saved, Err(LoginStoreError::Superseded)),
        "another holder"
    );
    assert_eq!(
        exposed(&stored_tokens(&fixture, grant).unwrap()),
        exposed(&old())
    );

    let (grant, mut lock) = locked(&fixture).await;
    diesel::update(github_user_tokens::table.find(grant))
        .set(github_user_tokens::secret_key_id.eq("dropped-key"))
        .execute(&mut fixture.connection())
        .unwrap();
    let unopened = sealed(&fixture, grant);
    let saved = lock.save(&old(), &new()).await;
    assert!(
        matches!(saved, Err(LoginStoreError::Superseded)),
        "a seal that no key opens"
    );
    assert_eq!(
        sealed(&fixture, grant),
        unopened,
        "a seal that no key opens"
    );
}
