//! The logs of the Git credential route name a refused user token with a
//! fixed text and hold no credential, over Postgres and the API's router.

#![allow(clippy::unwrap_used)]

use chrono::{TimeDelta, Utc};
use diesel::connection::SimpleConnection;
use mkc_github_interface::user_tokens::{Error, Result, ScopedToken};
use mokly_test_support::capture::Trace;
use tracing::Level;
use uuid::Uuid;

use crate::agent_sessions::tests::support::{Fixture, Reader};

use super::capture::{fields, logged, spanned, traced_runtime};
use super::credential_support::{
    FakeGitHub, ask, credential_fixture, granted, login_unavailable, rows, scoped,
};
use super::grants::{keep_grant, tokens};
use super::support::{connect, endpoint, served, start_turn};
use super::token_endpoint::{TokenEndpoint, refreshed};

/// A model login whose upstream no test request reaches.
const UNUSED_UPSTREAM: &str = "http://127.0.0.1:1";
/// The warning of GitHub's refusal of a kept grant's user token.
const REFUSED: &str = "GitHub refused the user token of a kept grant";
/// The error of a new token that got no row and was revoked.
const NOT_KEPT: &str = "a new scoped GitHub token could not be kept and was revoked at once";
/// The value that stands for the ID that the API gave a new token's row.
const ROW_ID: &str = "the new row's ID";

/// GitHub refuses the user token at the second scoped call, and makes
/// `ghs_scoped_{call}` at each other call.
fn refused_at_the_second_call(call: usize) -> Result<ScopedToken> {
    match call {
        2 => Err(Error::UserTokenRefused),
        _ => scoped(call),
    }
}

/// Make the database refuse each new scoped token row of `turn`.
fn refuse_rows_of(fixture: &Fixture, turn: Uuid) {
    fixture
        .connection()
        .batch_execute(&format!(
            "CREATE FUNCTION refuse_scoped_token() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF NEW.turn_id = '{turn}' THEN
                    RAISE EXCEPTION 'test scoped token write failure';
                END IF;
                RETURN NEW;
            END; $$;
            CREATE TRIGGER refuse_scoped_token BEFORE INSERT ON agent_turn_github_tokens
            FOR EACH ROW EXECUTE FUNCTION refuse_scoped_token();"
        ))
        .unwrap();
}

/// The level and the fields of each captured event with `message`. The value
/// of a `token_id` that holds a UUID becomes `ROW_ID`.
fn events_with(trace: &Trace, message: &str) -> Vec<(Level, Vec<(String, String)>)> {
    trace
        .events()
        .into_iter()
        .filter(|event| {
            event
                .fields
                .iter()
                .any(|(name, value)| name == "message" && value == message)
        })
        .map(|event| {
            let fields = event
                .fields
                .into_iter()
                .map(|(name, value)| match name.as_str() {
                    "token_id" if Uuid::parse_str(&value).is_ok() => (name, ROW_ID.to_owned()),
                    _ => (name, value),
                })
                .collect();
            (event.level, fields)
        })
        .collect()
}

#[test]
fn the_route_logs_name_a_refused_user_token_and_hold_no_credential() {
    let trace = Trace::default();
    let runtime = traced_runtime(&trace);
    let fake = FakeGitHub::new(refused_at_the_second_call);
    let github = TokenEndpoint::start(refreshed());
    let Some(fixture) = runtime.block_on(async { credential_fixture(&fake, &github.origin) })
    else {
        return;
    };
    let user = tokens("ghu_member", "ghr_member", Utc::now() + TimeDelta::hours(8));
    let turns = runtime.block_on(async {
        let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
        keep_grant(&fixture, Reader::Owner, &user, Utc::now());
        let issuer = served(&fixture).issuer.as_ref();
        [
            start_turn(&fixture, issuer, login),
            start_turn(&fixture, issuer, login),
            start_turn(&fixture, issuer, login),
        ]
    });
    let [(_, made), (refused_turn, refused), (unkept_turn, unkept)] = turns;
    refuse_rows_of(&fixture, unkept_turn);

    let answers = trace.in_scope(|| {
        runtime.block_on(async {
            [
                ask(&fixture, &made).await,
                ask(&fixture, &refused).await,
                ask(&fixture, &unkept).await,
            ]
        })
    });

    assert_eq!(
        answers,
        [
            granted("ghs_scoped_1"),
            login_unavailable(),
            login_unavailable()
        ]
    );
    assert_eq!(
        fake.revoked(),
        ["ghs_scoped_3"],
        "revokes of a token with no row"
    );
    assert_eq!(
        rows(&fixture, unkept_turn),
        Vec::<bool>::new(),
        "rows of the refused write"
    );
    let credentials = [
        ("the user token", "ghu_member"),
        ("the refresh token", "ghr_member"),
        ("the kept scoped token", "ghs_scoped_1"),
        ("the revoked scoped token", "ghs_scoped_3"),
        ("the first turn token", made.token.expose()),
        ("the second turn token", refused.token.expose()),
        ("the third turn token", unkept.token.expose()),
    ];
    for (name, credential) in credentials {
        assert!(!logged(&trace, credential), "an event holds {name}");
        assert!(!spanned(&trace, credential), "a span holds {name}");
    }
    let refused_turn = refused_turn.to_string();
    assert_eq!(
        events_with(&trace, REFUSED),
        [(
            Level::WARN,
            fields(&[
                ("message", REFUSED),
                ("turn_id", &refused_turn),
                ("outcome", r#""user_token_refused""#),
            ])
        )]
    );
    let unkept_turn = unkept_turn.to_string();
    assert_eq!(
        events_with(&trace, NOT_KEPT),
        [(
            Level::ERROR,
            fields(&[
                ("message", NOT_KEPT),
                ("token_id", ROW_ID),
                ("turn_id", &unkept_turn),
            ])
        )]
    );
    assert_eq!(github.finish(), [], "refreshes of a fresh grant");
}
