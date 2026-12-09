//! The API of Open pull request with its doubles, and the readers' kept
//! grants.

use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_config::github::GitHubSettings;
use mkc_config::mokly_keys::MoklyKey;
use mkc_config::secret_keys::{SecretKey, read_secret_keys};
use mkc_config::settings::EnvironmentMock;
use mkc_store_interface::github_token::GitHubTokenWrite;
use mkc_store_interface::store::{Callback, Queries, Store};
use runner_protocol::sensitive::SensitiveString;
use runner_protocol::wire::Timestamp;
use runner_sidecar::logins::Tokens;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::github_grant::{self, GrantBinding};
use crate::secret_sealing::{KeyRing, SealedSecret};

use super::pull_request_doubles::{DoubleProviders, Doubles, token_source};
use super::runtime::test_runtime;
use super::settings::TitleSetup;
use super::support::{Fixture, Reader, factory};

/// Which optional parts of Open pull request the API has.
pub(super) struct Parts {
    pub(super) github: bool,
    pub(super) gateway: bool,
    /// Whether the token source double replaces the gateway's source.
    pub(super) token_double: bool,
}

/// The API with every part of Open pull request, and the token source double.
pub(super) const ALL: Parts = Parts {
    github: true,
    gateway: true,
    token_double: true,
};

/// The API with `parts` and `doubles`. The shared seed links `PROJECT` to
/// GitHub repository 43 of the workspace's connected installation.
pub(super) fn fixture(doubles: &Arc<Doubles>, parts: Parts) -> Option<Fixture> {
    let mut factory = factory(Arc::new(test_runtime(false).no_verify_in_drop()));
    factory.github = Arc::new(DoubleProviders(doubles.clone()));
    factory.github_tokens = parts.token_double.then(|| token_source(doubles.clone()));
    let keys = if parts.gateway {
        secret_keys()
    } else {
        Vec::new()
    };
    let github = parts.github.then(settings);
    Fixture::build(
        factory,
        github,
        keys,
        false,
        TitleSetup::off(),
        MoklyKey::Off,
        true,
    )
}

/// Keep a grant of `reader` with placeholder tokens, as a sign-in does.
pub(super) fn keep_grant(fixture: &Fixture, reader: Reader) -> Uuid {
    keep_grant_in(fixture.store.as_ref(), reader)
}

/// Keep a grant of `reader` in `store`, which replaces the reader's older
/// grant, as a new sign-in does.
pub(super) fn keep_grant_in(store: &dyn Store, reader: Reader) -> Uuid {
    save_grant(store, reader, observed(), |_| SealedSecret {
        key_id: "first".into(),
        bytes: vec![0; 32],
    })
}

/// Keep a grant of `reader` whose access token `access` expires in eight
/// hours, sealed with the API's keys and saved now, as a sign-in does. The
/// gateway gives such a token without a refresh.
pub(super) fn keep_sealed_grant(fixture: &Fixture, reader: Reader, access: &str) -> Uuid {
    let expires_at = Utc::now() + TimeDelta::hours(8);
    let tokens = Tokens {
        access_token: SensitiveString::new(access),
        refresh_token: SensitiveString::new("ghr_unused"),
        expires_at: Timestamp::from_millis(expires_at.timestamp_millis()).unwrap(),
    };
    let keys = KeyRing::new(secret_keys().into_iter().map(SecretKey::into_parts))
        .unwrap()
        .unwrap();
    save_grant(fixture.store.as_ref(), reader, Utc::now(), |binding| {
        github_grant::seal(&keys, binding, &tokens).unwrap()
    })
}

/// Save a grant of `reader` at `at`, with the secret that `seal` gives for
/// the grant's row.
fn save_grant(
    store: &dyn Store,
    reader: Reader,
    at: DateTime<Utc>,
    seal: impl Fn(GrantBinding) -> SealedSecret,
) -> Uuid {
    let id = Uuid::now_v7();
    let user = reader.id();
    let mut keep = |queries: &mut dyn Queries| {
        let github_user = queries.user_github_identity(user)?.unwrap().github_user_id;
        let sealed = seal(GrantBinding {
            id,
            user,
            github_user,
        });
        queries.save_github_token(&GitHubTokenWrite {
            id,
            user_id: user,
            github_user_id: github_user,
            secret_key_id: sealed.key_id,
            secret: sealed.bytes,
            at,
        })
    };
    store.transaction(&mut Callback(&mut keep)).unwrap();
    id
}

pub(super) fn observed() -> DateTime<Utc> {
    "2026-12-01T09:00:00Z".parse().unwrap()
}

fn settings() -> GitHubSettings {
    GitHubSettings {
        app_id: 123,
        client_id: "Iv1.fixture".into(),
        client_secret: "fixture-client-secret".into(),
        app_slug: "mokly-test".into(),
        private_key: "unused-private-key".into(),
        webhook_secret: "unused-webhook-secret".into(),
        api_origin: "https://api.github.com".into(),
        web_origin: "https://github.com".into(),
    }
}

fn secret_keys() -> Vec<SecretKey> {
    let environment = Unimock::new(
        EnvironmentMock::get
            .some_call(matching!("MKC_SECRET_KEYS"))
            .returns(Some(
                "first:AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8".to_owned(),
            )),
    );
    read_secret_keys(&environment).unwrap()
}
