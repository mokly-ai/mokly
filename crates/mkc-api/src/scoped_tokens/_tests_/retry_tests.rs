//! A failed revoke, and a token that the key ring cannot open, are counted
//! and tried again after a doubling pause.

#![allow(clippy::unwrap_used)]

use chrono::TimeDelta;
use mkc_github_interface::user_tokens::{Error, Revocation};
use mokly_test_support::capture::Trace;
use tracing::Level;
use uuid::Uuid;

use crate::polling_loop::WorkerPass;
use crate::scoped_tokens::seal::TokenBinding;

use super::recording::{RecordingTokens, events, fields, revoker, revoker_with};
use super::support::{
    NewToken, Stored, delay, fixture, keep, keep_sealed_for, keep_with, key_ring, newer_key_ring,
    now, session, stop, stored, turn,
};

/// The warning of a token that the key ring cannot open.
const UNOPENED: &str = "scoped GitHub token could not be opened and waits for a retry";

/// The row after `attempts` failed revokes, due at `due_in` from now.
fn waiting(attempts: i32, due_in: TimeDelta) -> Option<Stored> {
    Some(Stored {
        attempts,
        due_at: Some(now() + due_in),
    })
}

/// The level and the fields of each warning and error of `trace`, sorted.
fn notices(trace: &Trace) -> Vec<(Level, Vec<(String, String)>)> {
    let mut notices: Vec<_> = events(trace)
        .into_iter()
        .filter(|(level, _)| *level == Level::WARN || *level == Level::ERROR)
        .collect();
    notices.sort();
    notices
}

/// The warning of the token `id` of `turn` that did not open at its try
/// number `attempts`.
fn unopened(id: Uuid, turn: Uuid, attempts: &str) -> (Level, Vec<(String, String)>) {
    let fields = fields(&[
        ("message", UNOPENED),
        ("token_id", &id.to_string()),
        ("turn_id", &turn.to_string()),
        ("attempts", attempts),
    ]);
    (Level::WARN, fields)
}

/// The error `message` of the deleted token `id` of `turn`.
fn deleted(message: &str, id: Uuid, turn: Uuid) -> (Level, Vec<(String, String)>) {
    let fields = fields(&[
        ("message", message),
        ("token_id", &id.to_string()),
        ("turn_id", &turn.to_string()),
    ]);
    (Level::ERROR, fields)
}

#[tokio::test]
async fn a_failed_revoke_waits_with_a_doubling_pause_and_counts_the_failure() {
    let Some(fixture) = fixture() else {
        return;
    };
    let session = session(&fixture);
    let turn = turn(&fixture, session, now() + TimeDelta::hours(1));
    let token = keep(
        &fixture,
        &NewToken {
            turn,
            text: "ghu_failing",
            created_at: now() - TimeDelta::minutes(30),
            expires_at: Some(now() + TimeDelta::hours(7)),
            replaces: None,
        },
    );
    stop(&fixture, turn, false);
    let github = RecordingTokens::new(|_| Err(Error::Unavailable));
    let trace = Trace::default();

    trace.in_scope(|| revoker(&fixture, now(), github.clone()).run_once());

    let five = TimeDelta::seconds(5);
    assert_eq!(stored(&fixture, token), waiting(1, five));
    let notices: Vec<_> = events(&trace)
        .into_iter()
        .filter(|(level, _)| *level == Level::WARN || *level == Level::ERROR)
        .collect();
    assert_eq!(
        notices,
        [(
            Level::WARN,
            fields(&[
                (
                    "message",
                    "scoped GitHub token revoke failed and waits for a retry"
                ),
                ("token_id", &token.to_string()),
                ("turn_id", &turn.to_string()),
                ("outcome", r#""unavailable""#),
                ("attempts", "1"),
            ])
        )]
    );
    revoker(&fixture, now() + TimeDelta::seconds(4), github.clone()).run_once();
    assert_eq!(
        github.revoked(),
        ["ghu_failing"],
        "a pass before the pause ends"
    );
    revoker(&fixture, now() + five, github.clone()).run_once();
    assert_eq!(github.revoked(), ["ghu_failing", "ghu_failing"]);
    assert_eq!(
        stored(&fixture, token),
        waiting(2, five + TimeDelta::seconds(10))
    );
    let hour = TimeDelta::hours(1);
    delay(&fixture, token, 6, now() + hour);
    revoker(&fixture, now() + hour, github.clone()).run_once();
    assert_eq!(
        stored(&fixture, token),
        waiting(7, hour + TimeDelta::minutes(5)),
        "the pause stops at 5 minutes"
    );
}

#[tokio::test]
async fn a_token_that_does_not_open_waits_until_a_replica_with_its_key_or_its_expiry_settles_it() {
    let Some(fixture) = fixture() else {
        return;
    };
    let session = session(&fixture);
    let turns = [(); 5].map(|()| turn(&fixture, session, now() + TimeDelta::hours(1)));
    let [other_row, other_turn, newer, expired, abandoned] = turns;
    let token = |turn, text| NewToken {
        turn,
        text,
        created_at: now() - TimeDelta::hours(1),
        expires_at: Some(now() + TimeDelta::hours(7)),
        replaces: None,
    };
    let other_row_token = keep_sealed_for(
        &fixture,
        &token(other_row, "ghu_other_row"),
        &key_ring(),
        |_| TokenBinding {
            id: Uuid::now_v7(),
            turn: other_row,
        },
    );
    let other_turn_token = keep_sealed_for(
        &fixture,
        &token(other_turn, "ghu_other_turn"),
        &key_ring(),
        |id| TokenBinding {
            id,
            turn: other_row,
        },
    );
    let newer_keys = newer_key_ring();
    let newer_token = keep_with(&fixture, &token(newer, "ghu_newer_key"), &newer_keys);
    let past_expiry = NewToken {
        expires_at: Some(now() - TimeDelta::minutes(1)),
        ..token(expired, "ghu_expired")
    };
    let expired_token = keep_with(&fixture, &past_expiry, &newer_keys);
    let no_expiry = NewToken {
        created_at: now() - TimeDelta::hours(8),
        expires_at: None,
        ..token(abandoned, "ghu_abandoned")
    };
    let abandoned_token = keep_with(&fixture, &no_expiry, &newer_keys);
    delay(&fixture, expired_token, 2, now() - TimeDelta::seconds(1));
    for turn in turns {
        stop(&fixture, turn, false);
    }
    let github = RecordingTokens::new(|_| Ok(Revocation::Revoked));
    let (first, second) = (Trace::default(), Trace::default());

    first.in_scope(|| revoker(&fixture, now(), github.clone()).run_once());

    let five = TimeDelta::seconds(5);
    assert_eq!(
        github.revoked(),
        Vec::<String>::new(),
        "a pass without the key"
    );
    for (case, id, state) in [
        ("sealed for another row", other_row_token, waiting(1, five)),
        (
            "sealed for another turn",
            other_turn_token,
            waiting(1, five),
        ),
        (
            "sealed with a key that the ring lacks",
            newer_token,
            waiting(1, five),
        ),
        ("past its expiry after failed tries", expired_token, None),
        ("8 hours old with no expiry", abandoned_token, None),
    ] {
        assert_eq!(stored(&fixture, id), state, "{case}");
    }
    let mut expected = vec![
        unopened(other_row_token, other_row, "1"),
        unopened(other_turn_token, other_turn, "1"),
        unopened(newer_token, newer, "1"),
        deleted(
            "scoped GitHub token lived to its expiry after failed revokes",
            expired_token,
            expired,
        ),
        deleted(
            "scoped GitHub token with no expiry abandoned after 8 hours",
            abandoned_token,
            abandoned,
        ),
    ];
    expected.sort();
    assert_eq!(notices(&first), expected);

    second.in_scope(|| revoker_with(&fixture, now() + five, github.clone(), newer_keys).run_once());

    assert_eq!(
        github.revoked(),
        ["ghu_newer_key"],
        "a replica with the key"
    );
    let doubled = five + TimeDelta::seconds(10);
    for (case, id, state) in [
        (
            "sealed for another row",
            other_row_token,
            waiting(2, doubled),
        ),
        (
            "sealed for another turn",
            other_turn_token,
            waiting(2, doubled),
        ),
        ("revoked by a replica with the key", newer_token, None),
    ] {
        assert_eq!(stored(&fixture, id), state, "{case}");
    }
    let mut expected = vec![
        unopened(other_row_token, other_row, "2"),
        unopened(other_turn_token, other_turn, "2"),
    ];
    expected.sort();
    assert_eq!(notices(&second), expected);
    let leaked = [&first, &second]
        .into_iter()
        .flat_map(events)
        .flat_map(|(_, fields)| fields)
        .any(|(_, value)| value.contains("ghu_"));
    assert!(!leaked, "a log holds a token");
}
