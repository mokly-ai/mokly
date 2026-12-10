//! The claim of the revoke loop: the due tokens, also those of a deleted
//! turn, the claim end, the limit, and the skip of a locked row.

use chrono::{DateTime, TimeDelta, Utc};
use diesel::prelude::*;
use diesel::sql_types;
use mkc_store_interface::scoped_tokens::ClaimedScopedToken;
use uuid::Uuid;

use super::support::{Fixture, PROJECT, digest, time, token, write};

fn claim(fixture: &Fixture, now: DateTime<Utc>, until: DateTime<Utc>, limit: i64) -> Vec<Uuid> {
    fixture
        .edit(|queries| queries.claim_scoped_tokens(now, until, limit))
        .into_iter()
        .map(|claimed| claimed.id)
        .collect()
}

/// The claimed token IDs, or `None` when the claim's transaction fails.
fn try_claim(fixture: &Fixture, now: DateTime<Utc>, until: DateTime<Utc>) -> Option<Vec<Uuid>> {
    let claimed = fixture.try_edit(|queries| queries.claim_scoped_tokens(now, until, 20))?;
    Some(claimed.into_iter().map(|claimed| claimed.id).collect())
}

#[test]
fn the_claim_takes_the_open_tokens_that_are_due_for_a_revoke() {
    let Some(fixture) = Fixture::new("scoped_tokens_claim") else {
        return;
    };
    let now = time(100);
    let running = fixture.turn(1, time(1000), None);
    let ended = fixture.turn(2, time(1000), None);
    let revoked = fixture.turn(3, time(1000), None);
    let expired = fixture.turn(4, now, None);
    let later = fixture.turn(5, now + TimeDelta::seconds(1), None);
    let delayed = fixture.turn(7, time(1000), None);
    let due_again = fixture.turn(8, time(1000), None);
    fixture.edit(|queries| {
        queries.keep_scoped_token(&write(1, running, time(10), None))?;
        queries.keep_scoped_token(&write(2, running, time(11), Some(token(1))))?;
        queries.keep_scoped_token(&write(3, ended, time(12), None))?;
        queries.keep_scoped_token(&write(4, revoked, time(13), None))?;
        queries.keep_scoped_token(&write(5, expired, time(14), None))?;
        queries.keep_scoped_token(&write(6, later, time(15), None))?;
        queries.keep_scoped_token(&write(8, delayed, time(17), None))?;
        queries.keep_scoped_token(&write(9, due_again, time(18), None))?;
        for turn in [ended, delayed, due_again] {
            queries.end_agent_turn(turn, time(50))?;
        }
        queries.revoke_agent_turn(revoked, &digest(3), time(50))?;
        queries.delay_scoped_token(token(8), 1, now + TimeDelta::seconds(1))?;
        queries.delay_scoped_token(token(9), 2, now)
    });
    let until = now + TimeDelta::minutes(1);

    let claimed = fixture.try_edit(|queries| queries.claim_scoped_tokens(now, until, 20));

    let ids = claimed
        .as_ref()
        .map(|claimed| claimed.iter().map(|claimed| claimed.id).collect::<Vec<_>>());
    assert_eq!(
        ids,
        Some(vec![token(1), token(3), token(4), token(5), token(9)])
    );
    assert_eq!(
        claimed.unwrap()[4],
        ClaimedScopedToken {
            id: token(9),
            turn_id: due_again,
            secret_key_id: "key-9".into(),
            secret: vec![1, 2, 9],
            expires_at: Some(time(18) + TimeDelta::hours(8)),
            created_at: time(18),
            revoke_attempts: 2,
        }
    );
    for id in [1, 3, 4, 5, 9] {
        assert_eq!(fixture.row(id).revoke_due_at, Some(until), "claimed {id}");
    }
    for (id, due_at) in [(2, None), (6, None), (8, Some(now + TimeDelta::seconds(1)))] {
        assert_eq!(fixture.row(id).revoke_due_at, due_at, "not claimed {id}");
    }
    assert_eq!(
        claim(&fixture, now, until, 20),
        Vec::<Uuid>::new(),
        "a claim before its end"
    );
    assert_eq!(
        claim(&fixture, until, until + TimeDelta::minutes(1), 1),
        [token(1)]
    );
}

#[test]
fn the_claim_takes_the_kept_token_of_a_running_turn_whose_project_is_deleted() {
    let Some(fixture) = Fixture::new("scoped_tokens_claim_deleted") else {
        return;
    };
    let turn = fixture.turn(1, time(1000), None);
    fixture.edit(|queries| queries.keep_scoped_token(&write(1, turn, time(10), None)));
    fixture.edit(|queries| queries.delete_project(PROJECT));
    let now = time(100);
    let until = now + TimeDelta::minutes(1);

    let claimed = fixture.edit(|queries| queries.claim_scoped_tokens(now, until, 20));

    assert_eq!(
        claimed,
        [ClaimedScopedToken {
            id: token(1),
            turn_id: turn,
            secret_key_id: "key-1".into(),
            secret: vec![1, 2, 1],
            expires_at: Some(time(10) + TimeDelta::hours(8)),
            created_at: time(10),
            revoke_attempts: 0,
        }]
    );
}

#[test]
fn the_claim_skips_a_token_that_another_transaction_locks() {
    let Some(fixture) = Fixture::new("scoped_tokens_claim_locked") else {
        return;
    };
    let turn = fixture.turn(1, time(1000), None);
    fixture.edit(|queries| {
        queries.keep_scoped_token(&write(1, turn, time(10), None))?;
        queries.keep_scoped_token(&write(2, turn, time(11), Some(token(1))))?;
        queries.end_agent_turn(turn, time(50)).map(|_| ())
    });
    let now = time(100);
    let until = now + TimeDelta::minutes(1);
    let mut holder = fixture.connection();

    let while_locked = holder
        .transaction::<_, diesel::result::Error, _>(|holder| {
            diesel::sql_query("SELECT id FROM agent_turn_github_tokens WHERE id = $1 FOR UPDATE")
                .bind::<sql_types::Uuid, _>(token(1))
                .execute(holder)?;
            Ok(try_claim(&fixture, now, until))
        })
        .unwrap();

    assert_eq!(while_locked, Some(vec![token(2)]));
    assert_eq!(
        claim(&fixture, now, until, 20),
        [token(1)],
        "after the lock"
    );
}
