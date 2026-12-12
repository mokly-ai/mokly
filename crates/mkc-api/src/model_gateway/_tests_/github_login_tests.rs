//! The login store's GitHub login reads, with a mocked store.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_domain::ids::UserId;
use mkc_store_interface::github_token::{GitHubTokensMock, StoredGitHubToken};
use mkc_store_interface::store::{StoreMock, Transaction};
use mokly_test_support::capture::Trace;
use runner_sidecar::logins::{LoginStore, LoginStoreError};
use tokio::runtime::Builder;
use unimock::{MockFn, Unimock, matching};
use url::Url;
use uuid::Uuid;

use crate::github_grant::{self, GrantBinding};
use crate::model_gateway::github_logins::GitHubApp;
use crate::model_gateway::login_store::PostgresLoginStore;

use super::capture::{error_events, fields, logged};
use super::grants::{CLIENT_ID, CLIENT_SECRET, exposed, github_settings, tokens};
use super::support::key_ring;

const GRANT: Uuid = Uuid::from_u128(7);
const OTHER_GRANT: Uuid = Uuid::from_u128(10);
const MEMBER: UserId = UserId(Uuid::from_u128(8));
const OTHER_MEMBER: UserId = UserId(Uuid::from_u128(9));
const GITHUB_USER: i64 = 583_231;
const OTHER_GITHUB_USER: i64 = 583_232;

fn expiry() -> DateTime<Utc> {
    "2026-12-08T20:00:00Z".parse().unwrap()
}

/// The binding of the grant row of `MEMBER`.
fn binding() -> GrantBinding {
    GrantBinding {
        id: GRANT,
        user: MEMBER,
        github_user: GITHUB_USER,
    }
}

/// The grant row of `MEMBER`, with tokens sealed for its own binding.
fn stored(refused: bool) -> StoredGitHubToken {
    sealed_row(binding(), refused)
}

/// The grant row of `MEMBER`, with tokens sealed for `sealed_for`.
fn sealed_row(sealed_for: GrantBinding, refused: bool) -> StoredGitHubToken {
    let sealed = github_grant::seal(
        &key_ring(),
        sealed_for,
        &tokens("ghu_planted", "ghr_planted", expiry()),
    )
    .unwrap();
    StoredGitHubToken {
        id: GRANT,
        user_id: MEMBER,
        github_user_id: GITHUB_USER,
        secret_key_id: sealed.key_id,
        secret: sealed.bytes,
        refused,
        lease_holder: None,
    }
}

/// A store whose read of `GRANT` gives `row`, with the App of `web_origin`.
fn reading(row: Option<StoredGitHubToken>, web_origin: Option<&str>) -> PostgresLoginStore {
    let queries = Unimock::new(
        GitHubTokensMock::github_token
            .some_call(matching!(&GRANT))
            .returns(Ok(row)),
    );
    let store = Unimock::new(
        StoreMock::read
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut queries.clone()).map(|_| ())
            })),
    );
    let app = web_origin.map(|origin| GitHubApp::new(&github_settings(origin)).unwrap());
    PostgresLoginStore::new(Arc::new(store), key_ring(), Arc::new(Unimock::new(())), app)
}

#[tokio::test]
async fn a_grant_reads_as_a_login_of_the_app_with_the_token_url_of_its_web_origin() {
    let cases = [
        ("GitHub's own origin", "https://github.com", None),
        (
            "a development origin",
            "http://127.0.0.1:7060",
            Some("http://127.0.0.1:7060/login/oauth/access_token"),
        ),
    ];
    for (case, origin, refresh_url) in cases {
        let store = reading(Some(stored(false)), Some(origin));

        let login = store
            .github_login(&GRANT.to_string())
            .await
            .unwrap()
            .unwrap();

        let expected = tokens("ghu_planted", "ghr_planted", expiry());
        assert_eq!(exposed(&login.tokens), exposed(&expected), "{case}");
        assert_eq!(login.client_id, CLIENT_ID, "{case}");
        assert_eq!(login.client_secret.expose(), CLIENT_SECRET, "{case}");
        let refresh_url = refresh_url.map(|url| Url::parse(url).unwrap());
        assert_eq!(login.refresh_url, refresh_url, "{case}");
    }
}

#[tokio::test]
async fn a_marked_or_absent_grant_or_an_api_without_github_settings_holds_no_login() {
    let origin = Some("https://github.com");
    let cases = [
        (
            "a marked grant",
            reading(Some(stored(true)), origin),
            GRANT.to_string(),
        ),
        ("an absent grant", reading(None, origin), GRANT.to_string()),
        (
            "no GitHub settings",
            PostgresLoginStore::new(
                Arc::new(Unimock::new(())),
                key_ring(),
                Arc::new(Unimock::new(())),
                None,
            ),
            GRANT.to_string(),
        ),
        (
            "an ID that is not a UUID",
            PostgresLoginStore::new(
                Arc::new(Unimock::new(())),
                key_ring(),
                Arc::new(Unimock::new(())),
                GitHubApp::new(&github_settings("https://github.com")).ok(),
            ),
            "not-a-grant-id".into(),
        ),
    ];
    for (case, store, id) in cases {
        let login = store.github_login(&id).await.unwrap();

        assert!(login.is_none(), "{case}");
    }
}

#[test]
fn a_grant_sealed_for_another_row_is_unavailable_and_logs_no_token() {
    let runtime = Builder::new_current_thread().enable_all().build().unwrap();
    let mut edited_account = stored(false);
    edited_account.github_user_id = OTHER_GITHUB_USER;
    let cases = [
        (
            "sealed for another member",
            sealed_row(
                GrantBinding {
                    user: OTHER_MEMBER,
                    ..binding()
                },
                false,
            ),
        ),
        (
            "sealed under another grant ID",
            sealed_row(
                GrantBinding {
                    id: OTHER_GRANT,
                    ..binding()
                },
                false,
            ),
        ),
        ("a row whose GitHub account was edited", edited_account),
    ];
    for (case, row) in cases {
        let store = reading(Some(row), Some("https://github.com"));
        let trace = Trace::default();

        let login = trace.in_scope(|| runtime.block_on(store.github_login(&GRANT.to_string())));

        assert!(matches!(login, Err(LoginStoreError::Unavailable)), "{case}");
        assert_eq!(
            error_events(&trace),
            [fields(&[
                ("message", "stored GitHub login could not be opened"),
                ("operation", r#""read GitHub login""#),
            ])],
            "{case}"
        );
        assert!(!logged(&trace, "planted"), "{case}");
    }
}
