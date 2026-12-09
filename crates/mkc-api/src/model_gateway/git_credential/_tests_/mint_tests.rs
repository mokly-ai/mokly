//! The mint task revokes each new token that gets no row, leaves the new
//! token of a turn that ended during the call to the revoke loop, and answers
//! the token that another request of the turn kept first, or no token when
//! that token does not open.

#![allow(clippy::unwrap_used)]

use std::io;
use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_auth::runtime::RuntimeMock;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::user_tokens::{Revocation, ScopedToken, TokenScope, UserTokensMock};
use mkc_store_interface::error::{Error, Result};
use mkc_store_interface::scoped_tokens::{KeptScopedToken, ScopedTokenKeep, ScopedTokensMock};
use mkc_store_interface::store::{StoreMock, Transaction};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::model_gateway::git_credential::credentials::Credential;
use crate::scoped_tokens::seal::{self, TokenBinding};
use crate::secret_sealing::KeyRing;

use super::Mint;

const TURN: Uuid = Uuid::from_u128(1);
const ROW: Uuid = Uuid::from_u128(2);
const EARLIER: Uuid = Uuid::from_u128(3);
const SCOPE: TokenScope = TokenScope {
    target_id: 42,
    repository_id: 43,
};

fn keys() -> Arc<KeyRing> {
    Arc::new(
        KeyRing::new([("first".to_owned(), [1; 32])])
            .unwrap()
            .unwrap(),
    )
}

fn now() -> DateTime<Utc> {
    "2026-12-08T12:00:00Z".parse().unwrap()
}

/// The mint of a new token from the user token `ghu_member`, over `store`,
/// with GitHub's calls of `github`.
fn mint(store: Unimock, github: Unimock) -> Mint {
    Mint {
        store: Arc::new(store),
        runtime: Arc::new(Unimock::new((
            RuntimeMock::id.some_call(matching!()).returns(ROW),
            RuntimeMock::now.some_call(matching!()).returns(now()),
        ))),
        keys: keys(),
        github: Arc::new(github),
        user_token: Secret::new("ghu_member".into()),
        user_token_digest: "user-token-digest".into(),
        scope: SCOPE,
        turn: TURN,
        replaces: None,
    }
}

/// A store whose transaction runs its work against a keep write that gives
/// `outcome`.
fn keeping(outcome: impl Fn() -> Result<ScopedTokenKeep> + Send + Sync + 'static) -> Unimock {
    let queries = Unimock::new(
        ScopedTokensMock::keep_scoped_token
            .some_call(matching!((write) if write.id == ROW && write.turn_id == TURN))
            .answers_arc(Arc::new(move |_, _| outcome())),
    );
    Unimock::new(
        StoreMock::transaction
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut queries.clone()).map(|_| ())
            })),
    )
}

/// The token `ghs_earlier` that another request of the turn kept first,
/// sealed for its row.
fn earlier() -> KeptScopedToken {
    let binding = TokenBinding {
        id: EARLIER,
        turn: TURN,
    };
    let sealed = seal::seal(&keys(), binding, &Secret::new("ghs_earlier".into())).unwrap();
    KeptScopedToken {
        id: EARLIER,
        secret_key_id: sealed.key_id,
        secret: sealed.bytes,
        user_token_digest: "user-token-digest".into(),
        expires_at: None,
    }
}

/// GitHub's scoped call, which makes `ghs_new`; any other call fails the
/// test.
fn github_making_the_new_token() -> Unimock {
    Unimock::new(
        UserTokensMock::scoped
            .some_call(matching!(_, _))
            .answers(&|_, _, _| {
                Ok(ScopedToken {
                    token: Secret::new("ghs_new".into()),
                    expires_at: None,
                })
            }),
    )
}

/// GitHub's calls: the scoped call makes `ghs_new`, and a revoke of
/// `ghs_new` succeeds.
fn github_revoking_the_new_token() -> Unimock {
    Unimock::new((
        UserTokensMock::scoped
            .some_call(matching!((user, scope) if user.expose() == "ghu_member" && *scope == SCOPE))
            .answers(&|_, _, _| {
                Ok(ScopedToken {
                    token: Secret::new("ghs_new".into()),
                    expires_at: None,
                })
            }),
        UserTokensMock::revoke
            .some_call(matching!((token) if token.expose() == "ghs_new"))
            .returns(Ok(Revocation::Revoked)),
    ))
}

#[test]
fn a_new_token_that_cannot_be_kept_is_revoked_at_once() {
    let failing = Unimock::new(
        StoreMock::transaction
            .some_call(matching!(_))
            .answers(&|_, _| Err(Error::internal(io::Error::other("database unavailable")))),
    );

    let answered = mint(failing, github_revoking_the_new_token()).run();

    assert!(matches!(answered, Credential::Unavailable));
}

#[test]
fn a_new_token_whose_turn_is_gone_is_revoked_at_once() {
    let store = keeping(|| Ok(ScopedTokenKeep::NoTurn));

    let answered = mint(store, github_revoking_the_new_token()).run();

    assert!(matches!(answered, Credential::InvalidTurn));
}

#[test]
fn a_new_token_of_a_turn_that_ended_during_the_call_is_left_to_the_revoke_loop() {
    let store = keeping(|| Ok(ScopedTokenKeep::TurnEnded));

    let answered = mint(store, github_making_the_new_token()).run();

    assert!(matches!(answered, Credential::InvalidTurn));
}

#[test]
fn a_token_that_another_request_kept_first_answers_the_request() {
    let store = keeping(|| Ok(ScopedTokenKeep::Preceded(earlier())));

    let answered = mint(store, github_making_the_new_token()).run();

    assert!(matches!(answered, Credential::Token(token) if token.expose() == "ghs_earlier"));
}

#[test]
fn a_token_that_another_request_kept_first_but_that_does_not_open_answers_no_token() {
    let unopenable = KeptScopedToken {
        secret_key_id: "dropped-key".into(),
        ..earlier()
    };
    let store = keeping(move || Ok(ScopedTokenKeep::Preceded(unopenable.clone())));

    let answered = mint(store, github_making_the_new_token()).run();

    assert!(matches!(answered, Credential::Unavailable));
}
