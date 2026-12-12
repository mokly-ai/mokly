//! The turns, the sealed tokens and the stored rows of the revoke loop
//! tests, over the Postgres fixture of the session routes.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_turn_github_tokens::agent_turn_github_tokens;
use mkc_domain::values::SessionAgent;
use mkc_github_interface::credentials::Secret;
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::scoped_tokens::{ScopedTokenKeep, ScopedTokenWrite};
use mkc_store_interface::store::Callback;
use uuid::Uuid;

use crate::agent_sessions::tests::fixture_records::seed_sandbox;
use crate::agent_sessions::tests::support::{Fixture, PROJECT, Reader};
use crate::scoped_tokens::seal::{self, TokenBinding};
use crate::secret_sealing::KeyRing;

pub(super) fn now() -> DateTime<Utc> {
    "2026-12-08T12:00:00Z".parse().unwrap()
}

pub(super) fn key_ring() -> Arc<KeyRing> {
    Arc::new(
        KeyRing::new([("first".to_owned(), [1; 32])])
            .unwrap()
            .unwrap(),
    )
}

/// The key list of another replica, which seals with a newer key that
/// `key_ring` lacks and still opens what `key_ring` sealed.
pub(super) fn newer_key_ring() -> Arc<KeyRing> {
    let keys = [
        ("second".to_owned(), [2; 32]),
        ("first".to_owned(), [1; 32]),
    ];
    Arc::new(KeyRing::new(keys).unwrap().unwrap())
}

/// The API over a scratch schema, with no key ring of its own.
pub(super) fn fixture() -> Option<Fixture> {
    Fixture::with_agent_logins(Vec::new(), false)
}

/// A new session of the project, which holds the turns of a test.
pub(super) fn session(fixture: &Fixture) -> Uuid {
    let session = Uuid::now_v7();
    let branch = Uuid::now_v7();
    let actor = SessionActor {
        id: Reader::Owner.id(),
        name: Reader::Owner.name().into(),
    };
    let start = now() - TimeDelta::hours(9);
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_agent_branch(&AgentBranch {
                id: branch,
                project_id: PROJECT,
                name: format!("starter/{}", session.simple()),
                start_branch: "main".into(),
                creator: actor.clone(),
                created_at: start,
            })?;
            queries.insert_agent_session(&SessionStart {
                id: session,
                project_id: PROJECT,
                agent_branch_id: branch,
                agent: SessionAgent::Claude,
                starter: actor.clone(),
                created_at: start,
            })?;
            seed_sandbox(queries, branch, session, start)
        }))
        .unwrap();
    session
}

/// The digest of the turn token of `turn`.
fn digest(turn: Uuid) -> String {
    format!("turn-digest-{turn}")
}

/// A new turn of `session`, started 9 hours ago, whose token expires at
/// `expires_at`.
pub(super) fn turn(fixture: &Fixture, session: Uuid, expires_at: DateTime<Utc>) -> Uuid {
    let turn = Uuid::now_v7();
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_agent_turn(&NewAgentTurn {
                id: turn,
                session_id: session,
                sandbox_id: session,
                model: Default::default(),
                effort: Default::default(),
                stop_cause: None,
                login_id: "login".into(),
                token_digest: digest(turn),
                started_at: now() - TimeDelta::hours(9),
                expires_at,
                github_grant_id: None,
            })
        }))
        .unwrap();
    turn
}

/// End `turn` as the runner's end does, or revoke its token as the runner's
/// revoke does.
pub(super) fn stop(fixture: &Fixture, turn: Uuid, revoke: bool) {
    let at = now() - TimeDelta::minutes(1);
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            if revoke {
                queries.revoke_agent_turn(turn, &digest(turn), at)
            } else {
                queries.end_agent_turn(turn, at).map(|_| ())
            }
        }))
        .unwrap();
}

/// One token of a turn, as a keep write receives it.
pub(super) struct NewToken<'a> {
    pub(super) turn: Uuid,
    pub(super) text: &'a str,
    pub(super) created_at: DateTime<Utc>,
    pub(super) expires_at: Option<DateTime<Utc>>,
    pub(super) replaces: Option<Uuid>,
}

/// Keep `token` under a new row ID, sealed with `keys` for the binding that
/// `sealed_for` gives for that ID, and return the row ID.
pub(super) fn keep_sealed_for(
    fixture: &Fixture,
    token: &NewToken<'_>,
    keys: &KeyRing,
    sealed_for: impl Fn(Uuid) -> TokenBinding,
) -> Uuid {
    let id = Uuid::now_v7();
    let sealed = seal::seal(keys, sealed_for(id), &Secret::new(token.text.into())).unwrap();
    let write = ScopedTokenWrite {
        id,
        turn_id: token.turn,
        secret_key_id: sealed.key_id,
        secret: sealed.bytes,
        user_token_digest: "user-token-digest".into(),
        expires_at: token.expires_at,
        replaces: token.replaces,
        at: token.created_at,
    };
    let mut kept = None;
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            kept = Some(queries.keep_scoped_token(&write)?);
            Ok(())
        }))
        .unwrap();
    assert!(
        matches!(
            kept,
            Some(ScopedTokenKeep::Kept | ScopedTokenKeep::TurnEnded)
        ),
        "{kept:?}"
    );
    id
}

/// Keep `token` sealed with `keys` for its own row, and return the row ID.
pub(super) fn keep_with(fixture: &Fixture, token: &NewToken<'_>, keys: &KeyRing) -> Uuid {
    keep_sealed_for(fixture, token, keys, |id| TokenBinding {
        id,
        turn: token.turn,
    })
}

/// Keep `token` sealed with `key_ring` for its own row, and return the row ID.
pub(super) fn keep(fixture: &Fixture, token: &NewToken<'_>) -> Uuid {
    keep_with(fixture, token, &key_ring())
}

/// Record `attempts` failed revokes of the token `id`, due again at `due_at`.
pub(super) fn delay(fixture: &Fixture, id: Uuid, attempts: i32, due_at: DateTime<Utc>) {
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            queries.delay_scoped_token(id, attempts, due_at)
        }))
        .unwrap();
}

/// The retry state of one stored token row.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct Stored {
    pub(super) attempts: i32,
    pub(super) due_at: Option<DateTime<Utc>>,
}

/// The retry state of the row of the token `id`, or `None` once the revoke
/// loop deleted the row.
pub(super) fn stored(fixture: &Fixture, id: Uuid) -> Option<Stored> {
    agent_turn_github_tokens::table
        .find(id)
        .select((
            agent_turn_github_tokens::revoke_attempts,
            agent_turn_github_tokens::revoke_due_at,
        ))
        .first::<(i32, Option<DateTime<Utc>>)>(&mut fixture.connection())
        .optional()
        .unwrap()
        .map(|(attempts, due_at)| Stored { attempts, due_at })
}
