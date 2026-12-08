//! The scoped GitHub tokens of agent turns against Postgres.

#![allow(clippy::unwrap_used)]

use chrono::{DateTime, TimeDelta, Utc};
use diesel::prelude::*;
use diesel::result::{DatabaseErrorKind, Error as DatabaseError};
use mkc_db::schema::agent_turn_github_tokens::agent_turn_github_tokens;
use mkc_store_interface::github_identity::GitHubIdentity;
use mkc_store_interface::github_token::GitHubTokenWrite;
use mkc_store_interface::scoped_tokens::{KeptScopedToken, RunningTurn};
use mkc_store_interface::user::User;
use uuid::Uuid;

#[path = "scoped_tokens/claim_tests.rs"]
mod claim_tests;
#[path = "scoped_tokens/delete_tests.rs"]
mod delete_tests;
#[path = "scoped_tokens/keep_tests.rs"]
mod keep_tests;
#[path = "scoped_tokens/support.rs"]
mod support;

use self::support::{Fixture, PROJECT, STARTER, digest, login, time, token, write};

/// The running turn `id` of the project, with no grant and `kept`.
fn running(id: u128, kept: Option<KeptScopedToken>) -> RunningTurn {
    RunningTurn {
        id: Uuid::from_u128(id),
        login_id: login(id),
        project_id: PROJECT,
        github_grant_id: None,
        kept,
    }
}

fn read(fixture: &Fixture, turn: u128, at: DateTime<Utc>) -> Option<RunningTurn> {
    fixture.edit(|queries| queries.running_turn(&digest(turn), at))
}

#[test]
fn the_running_turn_of_a_digest_comes_with_its_login_project_and_kept_token() {
    let Some(fixture) = Fixture::new("scoped_tokens_read") else {
        return;
    };
    let turn = fixture.turn(1, time(100), None);
    let revoked = fixture.turn(2, time(100), None);
    fixture.edit(|queries| queries.revoke_agent_turn(revoked, &digest(2), time(5)));

    assert_eq!(read(&fixture, 1, time(50)), Some(running(1, None)));
    fixture.edit(|queries| queries.keep_scoped_token(&write(1, turn, time(10), None)));
    let kept = KeptScopedToken {
        id: token(1),
        secret_key_id: "key-1".into(),
        secret: vec![1, 2, 1],
        user_token_digest: "user-token-1".into(),
        expires_at: Some(time(10) + TimeDelta::hours(8)),
    };
    assert_eq!(read(&fixture, 1, time(99)), Some(running(1, Some(kept))));
    assert_eq!(read(&fixture, 1, time(100)), None, "at the turn's expiry");
    assert_eq!(read(&fixture, 2, time(50)), None, "a revoked turn");
    assert_eq!(
        fixture.edit(|queries| queries.running_turn("other-digest", time(50))),
        None,
        "an unknown digest"
    );

    fixture.edit(|queries| queries.retire_scoped_token(token(1), time(20)));
    assert_eq!(
        read(&fixture, 1, time(50)),
        Some(running(1, None)),
        "retired"
    );
    fixture.edit(|queries| queries.end_agent_turn(turn, time(60)));
    assert_eq!(read(&fixture, 1, time(50)), None, "an ended turn");
}

#[test]
fn deleting_a_grant_clears_it_from_its_turns() {
    let Some(fixture) = Fixture::new("scoped_tokens_grant") else {
        return;
    };
    let grant = |id: u128| GitHubTokenWrite {
        id: Uuid::from_u128(id),
        user_id: STARTER,
        github_user_id: 583_231,
        secret_key_id: "grant-key".into(),
        secret: vec![9],
        at: time(0),
    };
    fixture.edit(|queries| {
        queries.insert_user(&User {
            id: STARTER,
            email: "starter@example.com".into(),
            name: "Starter".into(),
            created_at: time(0),
        })?;
        queries.save_github_identity(&GitHubIdentity {
            github_user_id: 583_231,
            user_id: STARTER,
            login: "starter".into(),
            name: None,
            created_at: time(0),
        })?;
        queries.save_github_token(&grant(0xa1))
    });
    fixture.turn(1, time(100), Some(Uuid::from_u128(0xa1)));
    let named = read(&fixture, 1, time(50)).unwrap().github_grant_id;
    assert_eq!(named, Some(Uuid::from_u128(0xa1)));

    fixture.edit(|queries| queries.save_github_token(&grant(0xa2)));

    assert_eq!(read(&fixture, 1, time(50)), Some(running(1, None)));
}

/// Insert the token `id` of `turn` directly, kept unless `retired_at` is set.
fn insert(
    connection: &mut PgConnection,
    id: u128,
    turn: Uuid,
    retired_at: Option<DateTime<Utc>>,
) -> QueryResult<usize> {
    diesel::insert_into(agent_turn_github_tokens::table)
        .values((
            agent_turn_github_tokens::id.eq(token(id)),
            agent_turn_github_tokens::turn_id.eq(turn),
            agent_turn_github_tokens::secret_key_id.eq("key"),
            agent_turn_github_tokens::secret.eq(vec![1_u8]),
            agent_turn_github_tokens::user_token_digest.eq("user-token"),
            agent_turn_github_tokens::created_at.eq(time(1)),
            agent_turn_github_tokens::retired_at.eq(retired_at),
        ))
        .execute(connection)
}

#[test]
fn one_turn_keeps_at_most_one_token() {
    let Some(fixture) = Fixture::new("scoped_tokens_kept_index") else {
        return;
    };
    let turn = fixture.turn(1, time(100), None);
    let other = fixture.turn(2, time(100), None);
    let mut connection = fixture.connection();
    insert(&mut connection, 1, turn, Some(time(2))).unwrap();
    insert(&mut connection, 2, turn, None).unwrap();
    insert(&mut connection, 3, other, None).unwrap();

    let second = insert(&mut connection, 4, turn, None);

    assert!(
        matches!(
            second,
            Err(DatabaseError::DatabaseError(
                DatabaseErrorKind::UniqueViolation,
                _
            ))
        ),
        "{second:?}"
    );
}
