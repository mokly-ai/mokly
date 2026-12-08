//! The API of Open pull request with its doubles, a linked repository and the
//! readers' kept grants.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_config::github::GitHubSettings;
use mkc_config::secret_keys::{SecretKey, read_secret_keys};
use mkc_config::settings::EnvironmentMock;
use mkc_domain::ids::{InstallationId, RepositoryId};
use mkc_store_interface::github_installation::Installation;
use mkc_store_interface::github_repository::Repository;
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::github_token::GitHubTokenWrite;
use mkc_store_interface::store::{Callback, Queries, Store};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::pull_request_doubles::{DoubleProviders, Doubles, token_source};
use super::runtime::test_runtime;
use super::seed::WORKSPACE;
use super::support::{Fixture, PROJECT, Reader, factory};

/// The repository that `PROJECT` links: GitHub repository 43.
pub(super) const REPOSITORY: RepositoryId = RepositoryId(Uuid::from_u128(402));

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

/// The API with `parts` and `doubles`, and `PROJECT` linked to `REPOSITORY`.
pub(super) fn fixture(doubles: &Arc<Doubles>, parts: Parts) -> Option<Fixture> {
    let mut factory = factory(Arc::new(test_runtime(false).no_verify_in_drop()));
    factory.github = Arc::new(DoubleProviders(doubles.clone()));
    factory.github_tokens = parts.token_double.then(|| token_source(doubles.clone()));
    let keys = if parts.gateway {
        secret_keys()
    } else {
        Vec::new()
    };
    let fixture = Fixture::build(factory, parts.github.then(settings), keys, false)?;
    link(&fixture);
    Some(fixture)
}

/// Keep a grant of `reader` with placeholder tokens, as a sign-in does.
pub(super) fn keep_grant(fixture: &Fixture, reader: Reader) -> Uuid {
    keep_grant_in(fixture.store.as_ref(), reader)
}

/// Keep a grant of `reader` in `store`, which replaces the reader's older
/// grant, as a new sign-in does.
pub(super) fn keep_grant_in(store: &dyn Store, reader: Reader) -> Uuid {
    let id = Uuid::now_v7();
    let mut keep = |queries: &mut dyn Queries| {
        let github_user_id = queries
            .user_github_identity(reader.id())?
            .unwrap()
            .github_user_id;
        queries.save_github_token(&GitHubTokenWrite {
            id,
            user_id: reader.id(),
            github_user_id,
            secret_key_id: "first".into(),
            secret: vec![0; 32],
            at: observed(),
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

/// Link `PROJECT` to `REPOSITORY`, which a connected installation of the
/// workspace selects.
fn link(fixture: &Fixture) {
    let installation = InstallationId(Uuid::from_u128(401));
    let mut seed = |queries: &mut dyn Queries| {
        queries.save_github_installation(&Installation {
            id: installation,
            github_id: 41,
            app_id: 123,
            organization_id: Some(WORKSPACE),
            account_id: 42,
            account_name: "mokly-ai".into(),
            account_kind: AccountKind::Organization,
            manage_url: "https://github.com/organizations/mokly-ai/settings/installations/41"
                .into(),
            active: true,
            connected: true,
            updated_at: observed(),
        })?;
        queries.save_github_repository(&Repository {
            id: REPOSITORY,
            installation_id: installation,
            github_id: 43,
            full_name: "mokly-ai/mokly".into(),
            default_branch: "main".into(),
            private: false,
            active: true,
        })?;
        queries.link_github_project(PROJECT, REPOSITORY)
    };
    fixture.store.transaction(&mut Callback(&mut seed)).unwrap();
}
