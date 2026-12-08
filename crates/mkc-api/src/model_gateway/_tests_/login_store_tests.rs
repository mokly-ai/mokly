//! The login store's reads and refusal marks, with a mocked store.

#![allow(clippy::unwrap_used)]

use std::sync::{Arc, Mutex};

use chrono::{DateTime, Utc};
use mkc_auth::runtime::RuntimeMock;
use mkc_domain::ids::UserId;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::{
    AgentLoginKind, AgentLoginOwner, AgentLoginRefusal, AgentLoginsMock, StoredAgentLogin,
};
use mkc_store_interface::error::Error;
use mkc_store_interface::store::{StoreMock, Transaction};
use mokly_test_support::capture::Trace;
use ring::rand::SystemRandom;
use runner_protocol::turns::Agent;
use runner_sidecar::logins::{LoginId, LoginRefusal, LoginStore, LoginStoreError, ModelCredential};
use tokio::runtime::Builder;
use unimock::{MockFn, Unimock, matching};
use url::Url;
use uuid::Uuid;

use crate::agent_logins::service::associated_data;
use crate::model_gateway::login_store::PostgresLoginStore;
use crate::secret_sealing::{KeyRing, SealingNonce};

use super::capture::{error_events, fields, logged};

const LOGIN: Uuid = Uuid::from_u128(7);
const OWNER: AgentLoginOwner = AgentLoginOwner::User(UserId(Uuid::from_u128(8)));

fn key_ring() -> Arc<KeyRing> {
    Arc::new(
        KeyRing::new([("unit-key".into(), [9; 32])])
            .unwrap()
            .unwrap(),
    )
}

/// A login of `kind` whose document was sealed as a login of `sealed_as`.
fn stored(kind: AgentLoginKind, sealed_as: AgentLoginKind, document: &str) -> StoredAgentLogin {
    let data = associated_data(LOGIN, OWNER, SessionAgent::Claude, sealed_as);
    let nonce = SealingNonce::generate(&SystemRandom::new()).unwrap();
    let sealed = key_ring()
        .seal(nonce, data.as_bytes(), document.as_bytes())
        .unwrap();
    StoredAgentLogin {
        id: LOGIN,
        owner: OWNER,
        agent: SessionAgent::Claude,
        kind,
        secret_key_id: sealed.key_id,
        secret: sealed.bytes,
    }
}

fn reading(login: StoredAgentLogin) -> PostgresLoginStore {
    let queries = Unimock::new(
        AgentLoginsMock::agent_login_by_id
            .some_call(matching!(&LOGIN))
            .returns(Ok(Some(login))),
    );
    let store = Unimock::new(
        StoreMock::read
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut queries.clone()).map(|_| ())
            })),
    );
    PostgresLoginStore::new(
        Arc::new(store),
        key_ring(),
        Arc::new(Unimock::new(())),
        None,
    )
}

fn credential(credential: &ModelCredential) -> (&'static str, &str) {
    match credential {
        ModelCredential::ApiKey(key) => ("api key", key.expose()),
        ModelCredential::FixedToken(token) => ("fixed token", token.expose()),
        ModelCredential::OAuth { .. } => ("oauth", ""),
    }
}

#[tokio::test]
async fn each_stored_kind_reads_as_its_sidecar_credential() {
    let endpoint = "https://models.example.test/anthropic";
    let cases = [
        (
            AgentLoginKind::ApiKey,
            r#"{"apiKey":"provider-key"}"#.to_owned(),
            ("api key", "provider-key"),
            None,
        ),
        (
            AgentLoginKind::Endpoint,
            format!(r#"{{"apiKey":"endpoint-key","url":"{endpoint}"}}"#),
            ("api key", "endpoint-key"),
            Some(Url::parse(endpoint).unwrap()),
        ),
        (
            AgentLoginKind::Subscription,
            r#"{"token":"setup-token"}"#.to_owned(),
            ("fixed token", "setup-token"),
            None,
        ),
    ];
    for (kind, document, expected, upstream) in cases {
        let store = reading(stored(kind, kind, &document));

        let login = store
            .model_login(&LOGIN.to_string())
            .await
            .unwrap()
            .unwrap();

        assert_eq!(credential(&login.credential), expected, "{kind:?}");
        assert_eq!(login.upstream, upstream, "{kind:?}");
        assert_eq!(login.agent, Agent::Claude, "{kind:?}");
    }
}

#[test]
fn a_login_that_does_not_open_is_unavailable_and_logs_no_secret() {
    let runtime = Builder::new_current_thread().enable_all().build().unwrap();
    let cases = [
        (
            "sealed as another kind",
            AgentLoginKind::ApiKey,
            r#"{"token":"sk-ant-planted"}"#,
        ),
        (
            "a document whose parse error quotes it",
            AgentLoginKind::Subscription,
            r#""sk-ant-planted""#,
        ),
    ];
    for (case, sealed_as, document) in cases {
        let store = reading(stored(AgentLoginKind::Subscription, sealed_as, document));
        let trace = Trace::default();

        let login = trace.in_scope(|| runtime.block_on(store.model_login(&LOGIN.to_string())));

        assert!(matches!(login, Err(LoginStoreError::Unavailable)), "{case}");
        assert_eq!(
            error_events(&trace),
            [fields(&[
                ("message", "stored model login could not be opened"),
                ("operation", r#""read model login""#),
            ])],
            "{case}"
        );
        assert!(!logged(&trace, "sk-ant-planted"), "{case}");
    }
}

#[tokio::test]
async fn a_failed_store_call_is_unavailable() {
    let read = Unimock::new(
        StoreMock::read
            .some_call(matching!(_))
            .answers(&|_, _| Err(Error::internal_message("test store read failure"))),
    );
    let logins =
        PostgresLoginStore::new(Arc::new(read), key_ring(), Arc::new(Unimock::new(())), None);

    let login = logins.model_login(&LOGIN.to_string()).await;

    assert!(matches!(login, Err(LoginStoreError::Unavailable)));
    let write = Unimock::new(
        StoreMock::transaction
            .some_call(matching!(_))
            .answers(&|_, _| Err(Error::internal_message("test store write failure"))),
    );
    let runtime = Unimock::new(
        RuntimeMock::now
            .some_call(matching!())
            .returns(DateTime::UNIX_EPOCH),
    );
    let logins = PostgresLoginStore::new(Arc::new(write), key_ring(), Arc::new(runtime), None);
    let id = LoginId::Model(LOGIN.to_string());

    let marked = logins.login_refused(&id, LoginRefusal::Unauthorized).await;

    assert!(matches!(marked, Err(LoginStoreError::Unavailable)));
}

#[tokio::test]
async fn each_lasting_refusal_marks_the_model_login_at_the_runtime_time() {
    let at: DateTime<Utc> = DateTime::from_timestamp(1_800_000_000, 0).unwrap();
    let cases = [
        (LoginRefusal::Unauthorized, AgentLoginRefusal::Unauthorized),
        (
            LoginRefusal::UnauthorizedAfterRefresh,
            AgentLoginRefusal::Unauthorized,
        ),
        (
            LoginRefusal::RefreshRefused,
            AgentLoginRefusal::RefreshRejected,
        ),
    ];
    for (refusal, expected) in cases {
        let marks = Arc::new(Mutex::new(Vec::new()));
        let marked = marks.clone();
        let queries = Unimock::new(
            AgentLoginsMock::mark_agent_login_refused
                .some_call(matching!(_, _, _))
                .answers_arc(Arc::new(
                    move |_, id: Uuid, refusal: AgentLoginRefusal, at: DateTime<Utc>| {
                        marked.lock().unwrap().push((id, refusal, at));
                        Ok(())
                    },
                )),
        );
        let store = Unimock::new(StoreMock::transaction.some_call(matching!(_)).answers_arc(
            Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut queries.clone()).map(|_| ())
            }),
        ));
        let runtime = Unimock::new(RuntimeMock::now.some_call(matching!()).returns(at));
        let logins = PostgresLoginStore::new(Arc::new(store), key_ring(), Arc::new(runtime), None);

        let id = LoginId::Model(LOGIN.to_string());
        let result = logins.login_refused(&id, refusal).await;

        assert!(matches!(result, Ok(())), "{refusal:?}");
        assert_eq!(
            *marks.lock().unwrap(),
            [(LOGIN, expected, at)],
            "{refusal:?}"
        );
    }
}

#[tokio::test]
async fn a_refusal_of_an_unknown_id_marks_nothing() {
    let logins = PostgresLoginStore::new(
        Arc::new(Unimock::new(())),
        key_ring(),
        Arc::new(Unimock::new(())),
        None,
    );
    let cases = [
        (
            "an unknown model ID",
            LoginId::Model("not-a-login-id".into()),
        ),
        (
            "an unknown GitHub ID",
            LoginId::GitHub("not-a-grant-id".into()),
        ),
    ];
    for (case, id) in cases {
        let result = logins.login_refused(&id, LoginRefusal::Unauthorized).await;

        assert!(matches!(result, Ok(())), "{case}");
    }
}
