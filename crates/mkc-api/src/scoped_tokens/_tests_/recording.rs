//! The recording fake of GitHub's revoke call, the revoker at a set time,
//! and the captured logs of the revoke loop tests.

#![allow(clippy::unwrap_used, clippy::panic)]

use std::sync::{Arc, Mutex};

use chrono::{DateTime, Utc};
use mkc_auth::runtime::RuntimeMock;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::user_tokens::{Result, Revocation, ScopedToken, TokenScope, UserTokens};
use mokly_test_support::capture::Trace;
use tracing::Level;
use unimock::{MockFn, Unimock, matching};

use crate::agent_sessions::tests::support::Fixture;
use crate::scoped_tokens::revoker::DatabaseScopedTokenRevoker;
use crate::secret_sealing::KeyRing;

use super::support::key_ring;

/// GitHub's revoke call, which records each token and answers by its text.
pub(super) struct RecordingTokens {
    revoked: Mutex<Vec<String>>,
    answer: fn(&str) -> Result<Revocation>,
}

impl RecordingTokens {
    pub(super) fn new(answer: fn(&str) -> Result<Revocation>) -> Arc<Self> {
        Arc::new(Self {
            revoked: Mutex::new(Vec::new()),
            answer,
        })
    }

    /// The tokens that GitHub received, in the order of the calls.
    pub(super) fn revoked(&self) -> Vec<String> {
        self.revoked.lock().unwrap().clone()
    }
}

impl UserTokens for RecordingTokens {
    fn scoped(&self, _: &Secret, _: TokenScope) -> Result<ScopedToken> {
        panic!("the revoke loop never makes a scoped token")
    }

    fn revoke(&self, token: &Secret) -> Result<Revocation> {
        self.revoked.lock().unwrap().push(token.expose().to_owned());
        (self.answer)(token.expose())
    }
}

/// A revoker over the fixture's store whose clock stays at `at`, with the
/// key ring of the tests.
pub(super) fn revoker(
    fixture: &Fixture,
    at: DateTime<Utc>,
    github: Arc<RecordingTokens>,
) -> DatabaseScopedTokenRevoker {
    revoker_with(fixture, at, github, key_ring())
}

/// A revoker over the fixture's store whose clock stays at `at`, with the
/// key ring `keys`, as the revoker of another replica.
pub(super) fn revoker_with(
    fixture: &Fixture,
    at: DateTime<Utc>,
    github: Arc<RecordingTokens>,
    keys: Arc<KeyRing>,
) -> DatabaseScopedTokenRevoker {
    DatabaseScopedTokenRevoker {
        store: fixture.store.clone(),
        runtime: Arc::new(Unimock::new(
            RuntimeMock::now.each_call(matching!()).returns(at),
        )),
        keys,
        github,
    }
}

/// The level and the fields of each captured event, in their order.
pub(super) fn events(trace: &Trace) -> Vec<(Level, Vec<(String, String)>)> {
    trace
        .events()
        .into_iter()
        .map(|event| (event.level, event.fields))
        .collect()
}

/// The owned fields of one expected event.
pub(super) fn fields(pairs: &[(&str, &str)]) -> Vec<(String, String)> {
    pairs
        .iter()
        .map(|(name, value)| ((*name).to_owned(), (*value).to_owned()))
        .collect()
}
