//! The session read tells whether the API holds a usable GitHub grant of the member.

#![allow(clippy::unwrap_used)]

use chrono::{TimeDelta, Utc};
use mkc_store_interface::store::{Callback, Queries};
use serde_json::Value;

use crate::agent_sessions::tests::support::{Fixture, Reader, get};

use super::grants::{keep_grant, tokens};
use super::support::gateway_fixture;

async fn token_usable(fixture: &Fixture) -> Value {
    let session = fixture
        .response(get(Some(Reader::Owner), "/v1/session"), 200)
        .await;
    session["user"]["githubTokenUsable"].clone()
}

#[tokio::test]
async fn the_member_token_is_usable_only_while_an_unmarked_grant_is_kept() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    assert_eq!(token_usable(&fixture).await, false, "no grant");
    let fresh = tokens("ghu_fresh", "ghr_fresh", Utc::now() + TimeDelta::hours(8));
    let grant = keep_grant(&fixture, Reader::Owner, &fresh, Utc::now());

    assert_eq!(token_usable(&fixture).await, true, "a kept grant");

    let mut mark = |queries: &mut dyn Queries| queries.mark_github_token_refused(grant, Utc::now());
    fixture.store.transaction(&mut Callback(&mut mark)).unwrap();
    assert_eq!(token_usable(&fixture).await, false, "a marked grant");
}
