//! A failed revoke is counted and tried again after a doubling pause.

#![allow(clippy::unwrap_used)]

use chrono::TimeDelta;
use mkc_github_interface::user_tokens::Error;
use mokly_test_support::capture::Trace;
use tracing::Level;

use crate::scoped_tokens::revoker::ScopedTokenRevoker;

use super::recording::{RecordingTokens, events, fields, revoker};
use super::support::{NewToken, Stored, delay, fixture, keep, now, session, stop, stored, turn};

/// The open, sealed row after `attempts` failed revokes, due at `due_in`
/// from now.
fn waiting(attempts: i32, due_in: TimeDelta) -> Stored {
    Stored {
        close_reason: None,
        sealed: true,
        attempts,
        due_at: Some(now() + due_in),
    }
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
