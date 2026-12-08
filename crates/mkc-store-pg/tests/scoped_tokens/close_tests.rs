//! The close and the delay writes of the revoke loop.

use mkc_store_interface::scoped_tokens::ScopedTokenClose;

use super::support::{Fixture, TokenRow, open_row, time, token, write};

/// The row of the token `id` closed at `at` for `reason`.
fn closed_row(at: i64, reason: &str) -> TokenRow {
    TokenRow {
        retired_at: None,
        closed_at: Some(time(at)),
        close_reason: Some(reason.into()),
        secret_key_id: None,
        secret: None,
        revoke_attempts: 0,
        revoke_due_at: None,
    }
}

#[test]
fn a_close_drops_the_sealed_token_and_keeps_the_first_reason() {
    let Some(fixture) = Fixture::new("scoped_tokens_close") else {
        return;
    };
    let reasons = [
        (1, ScopedTokenClose::Revoked, "revoked"),
        (2, ScopedTokenClose::Gone, "gone"),
        (3, ScopedTokenClose::Expired, "expired"),
        (4, ScopedTokenClose::Abandoned, "abandoned"),
    ];
    for (id, reason, _) in reasons {
        let turn = fixture.turn(id, time(1000), None);
        fixture.edit(|queries| queries.keep_scoped_token(&write(id, turn, time(10), None)));
        let closed =
            fixture.try_edit(|queries| queries.close_scoped_token(token(id), time(20), reason));
        assert_eq!(closed, Some(()), "close of token {id}");
    }

    fixture.edit(|queries| queries.close_scoped_token(token(1), time(30), ScopedTokenClose::Gone));

    for (id, _, text) in reasons {
        assert_eq!(fixture.row(id), closed_row(20, text), "token {id}");
    }
}

#[test]
fn a_delay_sets_the_attempts_and_the_next_revoke_of_an_open_token() {
    let Some(fixture) = Fixture::new("scoped_tokens_delay") else {
        return;
    };
    let turn = fixture.turn(1, time(1000), None);
    let closed = fixture.turn(2, time(1000), None);
    fixture.edit(|queries| {
        queries.keep_scoped_token(&write(1, turn, time(10), None))?;
        queries.keep_scoped_token(&write(2, closed, time(10), None))?;
        queries.close_scoped_token(token(2), time(20), ScopedTokenClose::Gone)
    });

    fixture.edit(|queries| {
        queries.delay_scoped_token(token(1), 3, time(200))?;
        queries.delay_scoped_token(token(2), 3, time(200))
    });

    let delayed = TokenRow {
        revoke_attempts: 3,
        revoke_due_at: Some(time(200)),
        ..open_row(1, None)
    };
    assert_eq!(fixture.row(1), delayed);
    assert_eq!(fixture.row(2), closed_row(20, "gone"), "a closed token");
}
