//! The keep write of each case and the retire write.

use mkc_store_interface::scoped_tokens::{ScopedTokenClose, ScopedTokenKeep};
use uuid::Uuid;

use super::support::{Fixture, digest, open_row, time, token, write};

#[test]
fn a_new_token_of_a_turn_that_no_longer_runs_is_retired() {
    let Some(fixture) = Fixture::new("scoped_tokens_keep_ended") else {
        return;
    };
    let ended = fixture.turn(1, time(100), None);
    let revoked = fixture.turn(2, time(100), None);
    let expired = fixture.turn(3, time(10), None);
    let running = fixture.turn(4, time(11), None);
    fixture.edit(|queries| {
        queries.end_agent_turn(ended, time(5))?;
        queries.revoke_agent_turn(revoked, &digest(2), time(5))
    });

    for (id, turn) in [(1, ended), (2, revoked), (3, expired)] {
        let kept =
            fixture.edit(|queries| queries.keep_scoped_token(&write(id, turn, time(10), None)));
        assert_eq!(kept, ScopedTokenKeep::TurnEnded, "turn {id}");
        assert_eq!(fixture.row(id), open_row(id, Some(time(10))), "turn {id}");
    }
    let kept =
        fixture.edit(|queries| queries.keep_scoped_token(&write(4, running, time(10), None)));
    assert_eq!(kept, ScopedTokenKeep::Kept);
    let unknown = write(5, Uuid::from_u128(99), time(10), None);
    assert_eq!(
        fixture.edit(|queries| queries.keep_scoped_token(&unknown)),
        ScopedTokenKeep::NoTurn
    );
    assert_eq!(fixture.count(), 4, "no row for an unknown turn");
}

#[test]
fn a_token_that_another_request_kept_first_is_returned_and_the_new_one_retired() {
    let Some(fixture) = Fixture::new("scoped_tokens_keep_preceded") else {
        return;
    };
    let turn = fixture.turn(1, time(100), None);
    let first = fixture.edit(|queries| queries.keep_scoped_token(&write(1, turn, time(10), None)));
    assert_eq!(first, ScopedTokenKeep::Kept);
    let kept = fixture
        .edit(|queries| queries.running_turn(&digest(1), time(10)))
        .unwrap()
        .kept
        .unwrap();

    for (id, replaces) in [(2, None), (3, Some(token(9)))] {
        let outcome =
            fixture.edit(|queries| queries.keep_scoped_token(&write(id, turn, time(11), replaces)));
        assert_eq!(
            outcome,
            ScopedTokenKeep::Preceded(kept.clone()),
            "token {id}"
        );
        assert_eq!(fixture.row(id), open_row(id, Some(time(11))), "token {id}");
    }
    assert_eq!(fixture.row(1), open_row(1, None));
}

#[test]
fn a_token_that_replaces_the_kept_token_it_saw_is_kept() {
    let Some(fixture) = Fixture::new("scoped_tokens_keep_replace") else {
        return;
    };
    let turn = fixture.turn(1, time(100), None);
    fixture.edit(|queries| queries.keep_scoped_token(&write(1, turn, time(10), None)));

    let replaced = fixture
        .edit(|queries| queries.keep_scoped_token(&write(2, turn, time(11), Some(token(1)))));

    assert_eq!(replaced, ScopedTokenKeep::Kept);
    assert_eq!(fixture.row(1), open_row(1, Some(time(11))));
    assert_eq!(fixture.row(2), open_row(2, None));
    fixture.edit(|queries| queries.retire_scoped_token(token(2), time(12)));
    let after_retire = fixture
        .edit(|queries| queries.keep_scoped_token(&write(3, turn, time(13), Some(token(2)))));
    assert_eq!(after_retire, ScopedTokenKeep::Kept);
    assert_eq!(fixture.row(2), open_row(2, Some(time(12))));
    assert_eq!(fixture.row(3), open_row(3, None));
}

#[test]
fn a_retire_marks_an_open_token_once() {
    let Some(fixture) = Fixture::new("scoped_tokens_retire") else {
        return;
    };
    let turn = fixture.turn(1, time(100), None);
    let closed = fixture.turn(2, time(100), None);
    fixture.edit(|queries| {
        queries.keep_scoped_token(&write(1, turn, time(10), None))?;
        queries.keep_scoped_token(&write(2, closed, time(10), None))?;
        queries.close_scoped_token(token(2), time(15), ScopedTokenClose::Revoked)
    });

    fixture.edit(|queries| {
        queries.retire_scoped_token(token(1), time(20))?;
        queries.retire_scoped_token(token(1), time(21))?;
        queries.retire_scoped_token(token(2), time(21))
    });

    assert_eq!(fixture.row(1), open_row(1, Some(time(20))));
    assert_eq!(fixture.row(2).retired_at, None, "a closed token");
}
