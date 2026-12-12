//! The delete and the delay writes of the revoke loop.

use super::support::{Fixture, TokenRow, time, token, unclaimed_row, write};

#[test]
fn a_delete_removes_only_the_row_of_its_token() {
    let Some(fixture) = Fixture::new("scoped_tokens_delete") else {
        return;
    };
    let turn = fixture.turn(1, time(1000), None);
    fixture.edit(|queries| {
        queries.keep_scoped_token(&write(1, turn, time(10), None))?;
        queries.keep_scoped_token(&write(2, turn, time(11), Some(token(1))))
    });

    let deleted = fixture.try_edit(|queries| {
        queries.delete_scoped_token(token(1))?;
        queries.delete_scoped_token(token(1))
    });

    assert_eq!(deleted, Some(()), "a second delete of the same token");
    assert_eq!(fixture.ids(), [token(2)]);
}

#[test]
fn a_delay_sets_the_attempts_and_the_next_revoke_of_a_token() {
    let Some(fixture) = Fixture::new("scoped_tokens_delay") else {
        return;
    };
    let turn = fixture.turn(1, time(1000), None);
    fixture.edit(|queries| queries.keep_scoped_token(&write(1, turn, time(10), None)));

    fixture.edit(|queries| queries.delay_scoped_token(token(1), 3, time(200)));

    let delayed = TokenRow {
        revoke_attempts: 3,
        revoke_due_at: Some(time(200)),
        ..unclaimed_row(1, None)
    };
    assert_eq!(fixture.row(1), delayed);
}
