//! One pass of the revoke loop closes each due token for its reason.

#![allow(clippy::unwrap_used)]

use chrono::TimeDelta;
use mkc_github_interface::user_tokens::Revocation;
use mokly_test_support::capture::Trace;
use tracing::Level;
use uuid::Uuid;

use crate::scoped_tokens::revoker::ScopedTokenRevoker;
use crate::scoped_tokens::seal::TokenBinding;

use super::recording::{RecordingTokens, events, revoker};
use super::support::{
    NewToken, Stored, closed, delay, fixture, keep, keep_sealed_for, now, open, session, stop,
    stored, turn,
};

/// A token of `turn` made `age` before now, which GitHub lets live 7 more hours.
fn token(turn: Uuid, text: &str, age: TimeDelta) -> NewToken<'_> {
    NewToken {
        turn,
        text,
        created_at: now() - age,
        expires_at: Some(now() + TimeDelta::hours(7)),
        replaces: None,
    }
}

#[tokio::test]
async fn the_tokens_of_stopped_turns_and_retired_tokens_are_revoked_but_a_running_kept_one_is_not()
{
    let Some(fixture) = fixture() else {
        return;
    };
    let session = session(&fixture);
    let later = now() + TimeDelta::hours(1);
    let [ended, revoked, gone, running] = [(); 4].map(|()| turn(&fixture, session, later));
    let expired = turn(&fixture, session, now());
    let ended_token = keep(&fixture, &token(ended, "ghu_ended", TimeDelta::minutes(30)));
    let revoked_token = keep(
        &fixture,
        &token(revoked, "ghu_revoked", TimeDelta::minutes(30)),
    );
    let expired_token = keep(
        &fixture,
        &token(expired, "ghu_turn_expired", TimeDelta::hours(1)),
    );
    let gone_token = keep(&fixture, &token(gone, "ghu_gone", TimeDelta::minutes(30)));
    let retired = keep(
        &fixture,
        &token(running, "ghu_replaced", TimeDelta::minutes(20)),
    );
    let kept = keep(
        &fixture,
        &NewToken {
            replaces: Some(retired),
            ..token(running, "ghu_kept", TimeDelta::minutes(10))
        },
    );
    stop(&fixture, ended, false);
    stop(&fixture, revoked, true);
    stop(&fixture, gone, false);
    let github = RecordingTokens::new(|token| match token {
        "ghu_gone" => Ok(Revocation::Gone),
        _ => Ok(Revocation::Revoked),
    });

    revoker(&fixture, now(), github.clone()).run_once();

    let mut calls = github.revoked();
    calls.sort();
    assert_eq!(
        calls,
        [
            "ghu_ended",
            "ghu_gone",
            "ghu_replaced",
            "ghu_revoked",
            "ghu_turn_expired"
        ]
    );
    for (case, id, state) in [
        ("an ended turn", ended_token, closed("revoked")),
        ("a revoked turn", revoked_token, closed("revoked")),
        ("a turn past its expiry", expired_token, closed("revoked")),
        (
            "a token that GitHub no longer knows",
            gone_token,
            closed("gone"),
        ),
        (
            "a retired token of a running turn",
            retired,
            closed("revoked"),
        ),
        ("the kept token of a running turn", kept, open(None)),
    ] {
        assert_eq!(stored(&fixture, id), state, "{case}");
    }
}

#[tokio::test]
async fn expired_abandoned_and_unopenable_tokens_close_with_no_call() {
    let Some(fixture) = fixture() else {
        return;
    };
    let session = session(&fixture);
    let turns = [(); 7].map(|()| turn(&fixture, session, now() + TimeDelta::hours(1)));
    let [fresh, retried, abandoned, young, old, other_row, other_turn] = turns;
    let expiring = |turn, text, expires_at| NewToken {
        expires_at: Some(expires_at),
        ..token(turn, text, TimeDelta::hours(2))
    };
    let unexpiring = |turn, text, age| NewToken {
        expires_at: None,
        ..token(turn, text, age)
    };
    let fresh = keep(&fixture, &expiring(fresh, "ghu_expired", now()));
    let retried_token = keep(
        &fixture,
        &expiring(retried, "ghu_retried", now() - TimeDelta::minutes(1)),
    );
    let eight_hours = TimeDelta::hours(8);
    let abandoned = keep(
        &fixture,
        &unexpiring(abandoned, "ghu_abandoned", eight_hours),
    );
    let young = keep(
        &fixture,
        &unexpiring(young, "ghu_young", eight_hours - TimeDelta::seconds(1)),
    );
    let old = keep(&fixture, &token(old, "ghu_old", TimeDelta::hours(9)));
    let other_row_token = keep_sealed_for(
        &fixture,
        &token(other_row, "ghu_other_row", TimeDelta::hours(1)),
        |_| TokenBinding {
            id: Uuid::now_v7(),
            turn: other_row,
        },
    );
    let other_turn_token = keep_sealed_for(
        &fixture,
        &token(other_turn, "ghu_other_turn", TimeDelta::hours(1)),
        |id| TokenBinding {
            id,
            turn: other_row,
        },
    );
    delay(&fixture, retried_token, 2, now() - TimeDelta::seconds(1));
    for turn in turns {
        stop(&fixture, turn, false);
    }
    let github = RecordingTokens::new(|_| Ok(Revocation::Revoked));
    let trace = Trace::default();

    trace.in_scope(|| revoker(&fixture, now(), github.clone()).run_once());

    let mut calls = github.revoked();
    calls.sort();
    assert_eq!(calls, ["ghu_old", "ghu_young"]);
    let retried_state = Stored {
        attempts: 2,
        ..closed("expired")
    };
    for (case, id, state) in [
        ("expired with no failed revoke", fresh, closed("expired")),
        ("expired after failed revokes", retried_token, retried_state),
        ("8 hours old with no expiry", abandoned, closed("abandoned")),
        ("younger with no expiry", young, closed("revoked")),
        ("9 hours old with an expiry", old, closed("revoked")),
        (
            "sealed for another row",
            other_row_token,
            closed("abandoned"),
        ),
        (
            "sealed for another turn",
            other_turn_token,
            closed("abandoned"),
        ),
    ] {
        assert_eq!(stored(&fixture, id), state, "{case}");
    }
    let opened = "scoped GitHub token could not be opened and was abandoned";
    let mut expected = [
        (opened, other_row_token),
        (opened, other_turn_token),
        (
            "scoped GitHub token lived to its expiry after failed revokes",
            retried_token,
        ),
        (
            "scoped GitHub token with no expiry abandoned after 8 hours",
            abandoned,
        ),
    ]
    .map(|(message, id)| (message.to_owned(), id.to_string()));
    expected.sort();
    let mut errors: Vec<_> = events(&trace)
        .into_iter()
        .filter(|(level, _)| *level == Level::ERROR)
        .map(|(_, fields)| (fields[0].1.clone(), fields[1].1.clone()))
        .collect();
    errors.sort();
    assert_eq!(errors, expected);
    let leaked = events(&trace)
        .into_iter()
        .flat_map(|(_, fields)| fields)
        .any(|(_, value)| value.contains("ghu_"));
    assert!(!leaked, "a log holds a token");
}
