//! The Git credential route keeps one scoped token for each turn while that
//! token may answer, over Postgres and the API's router.

#![allow(clippy::unwrap_used)]

use chrono::{TimeDelta, Utc};
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::user_tokens::{Result, ScopedToken};

use crate::agent_sessions::tests::support::Reader;

use super::credential_support::{
    FakeGitHub, ask, credential_fixture, granted, rotate_grant, rows, scoped, scoped_in,
};
use super::grants::{keep_grant, tokens};
use super::support::{connect, endpoint, served, start_turn};
use super::token_endpoint::{TokenEndpoint, refreshed};

/// A model login whose upstream no test request reaches.
const UNUSED_UPSTREAM: &str = "http://127.0.0.1:1";

/// The first token of the first turn has 60 seconds left on the API's clock,
/// and the first token of the second turn has 61.
fn near_expiry(call: usize) -> Result<ScopedToken> {
    match call {
        1 => scoped_in(call, 60),
        3 => scoped_in(call, 61),
        _ => scoped(call),
    }
}

/// Each token comes with no expiry.
fn no_expiry(call: usize) -> Result<ScopedToken> {
    Ok(ScopedToken {
        token: Secret::new(format!("ghs_scoped_{call}")),
        expires_at: None,
    })
}

#[tokio::test]
async fn a_kept_token_answers_while_it_has_more_than_one_minute_left() {
    let fake = FakeGitHub::new(near_expiry);
    let github = TokenEndpoint::start(refreshed());
    let Some(fixture) = credential_fixture(&fake, &github.origin) else {
        return;
    };
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let user = tokens("ghu_member", "ghr_member", Utc::now() + TimeDelta::hours(8));
    keep_grant(&fixture, Reader::Owner, &user, Utc::now());
    let issuer = served(&fixture).issuer.as_ref();
    let (short, short_credential) = start_turn(&fixture, issuer, login);
    let (long, long_credential) = start_turn(&fixture, issuer, login);

    let short_first = ask(&fixture, &short_credential).await;
    let short_second = ask(&fixture, &short_credential).await;
    let long_first = ask(&fixture, &long_credential).await;
    let long_second = ask(&fixture, &long_credential).await;

    assert_eq!(short_first, granted("ghs_scoped_1"));
    assert_eq!(short_second, granted("ghs_scoped_2"), "1 minute left");
    assert_eq!(long_first, granted("ghs_scoped_3"));
    assert_eq!(long_second, granted("ghs_scoped_3"), "61 seconds left");
    assert_eq!(fake.scoped_calls().len(), 3, "scoped calls");
    assert_eq!(rows(&fixture, short), [(true, None), (false, None)]);
    assert_eq!(rows(&fixture, long), [(false, None)]);
    assert_eq!(github.finish(), [], "refreshes of a fresh grant");
}

#[tokio::test]
async fn a_kept_token_with_no_expiry_stays_until_the_user_token_changes() {
    let fake = FakeGitHub::new(no_expiry);
    let github = TokenEndpoint::start(refreshed());
    let Some(fixture) = credential_fixture(&fake, &github.origin) else {
        return;
    };
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let first = tokens("ghu_first", "ghr_first", Utc::now() + TimeDelta::hours(8));
    let grant = keep_grant(&fixture, Reader::Owner, &first, Utc::now());
    let (turn, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);

    let before = ask(&fixture, &credential).await;
    let again = ask(&fixture, &credential).await;
    rotate_grant(&fixture, Reader::Owner, grant, "ghu_second");
    let after = ask(&fixture, &credential).await;

    assert_eq!(before, granted("ghs_scoped_1"));
    assert_eq!(again, granted("ghs_scoped_1"), "the same user token");
    assert_eq!(after, granted("ghs_scoped_2"), "a changed user token");
    let users: Vec<_> = fake
        .scoped_calls()
        .into_iter()
        .map(|(user, _)| user)
        .collect();
    assert_eq!(users, ["ghu_first", "ghu_second"]);
    assert_eq!(rows(&fixture, turn), [(true, None), (false, None)]);
    assert_eq!(github.finish(), [], "refreshes of a fresh grant");
}
