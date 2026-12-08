//! A retried login write reuses its reserved ID and sealed credential.

#![allow(clippy::unwrap_used)]

use std::sync::{Arc, Mutex};

use chrono::DateTime;
use diesel::result::{self, DatabaseErrorKind};
use mkc_auth::runtime::RuntimeMock;
use mkc_domain::ids::UserId;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::{
    AgentLoginKind, AgentLoginOwner, AgentLoginWrite, AgentLoginsMock,
};
use mkc_store_interface::error::{Error, ErrorResultExt};
use mkc_store_interface::store::{Decision, StoreMock, Transaction};
use mkc_store_interface::user::{User, UsersMock};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::secret_sealing::KeyRing;

use super::{Action, AgentLoginsApi, AgentLoginsService, associated_data};

const ACTOR: UserId = UserId(Uuid::from_u128(1));
const OWNER: AgentLoginOwner = AgentLoginOwner::User(ACTOR);
const AGENT: SessionAgent = SessionAgent::Claude;
const RESERVED_ID: Uuid = Uuid::from_u128(2);

#[test]
fn retry_reuses_the_reserved_login_id_and_sealed_credential() {
    let writes = Arc::new(Mutex::new(Vec::new()));
    let first = record_attempt(Arc::clone(&writes), true);
    let retry = record_attempt(Arc::clone(&writes), false);
    let store = Unimock::new(
        StoreMock::transaction
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                let error = work.run(&mut first.clone()).unwrap_err();
                assert!(is_serialization_failure(&error), "{error:?}");
                assert_eq!(work.run(&mut retry.clone())?, Decision::Commit);
                Ok(())
            })),
    );
    let service = AgentLoginsService {
        store: Arc::new(store),
        runtime: Arc::new(Unimock::new((
            RuntimeMock::id.some_call(matching!()).returns(RESERVED_ID),
            RuntimeMock::now
                .some_call(matching!())
                .returns(DateTime::UNIX_EPOCH),
        ))),
        keys: Arc::new(
            KeyRing::new([("retry-key".into(), [5; 32])])
                .unwrap()
                .unwrap(),
        ),
        http_loopback: false,
    };
    let input = serde_json::from_str(r#"{"kind":"api-key","apiKey":"retry-credential"}"#).unwrap();

    let reply = service
        .execute(ACTOR, None, Action::Set(AGENT, input))
        .unwrap();

    assert_eq!(reply.status, 200);
    let writes = writes.lock().unwrap();
    assert_eq!(writes.len(), 2);
    let first = &writes[0];
    let retry = &writes[1];
    assert_eq!(first.id, RESERVED_ID);
    assert_eq!(retry.id, RESERVED_ID);
    assert_eq!(first.secret_key_id, retry.secret_key_id);
    assert_eq!(
        first.secret, retry.secret,
        "the retry must reuse the sealed credential"
    );
    let context = associated_data(RESERVED_ID, OWNER, AGENT, AgentLoginKind::ApiKey);
    let opened = service
        .keys
        .open(&retry.secret_key_id, context.as_bytes(), &retry.secret)
        .unwrap();
    assert_eq!(opened.expose(), br#"{"apiKey":"retry-credential"}"#);
}

fn record_attempt(writes: Arc<Mutex<Vec<AgentLoginWrite>>>, fail_write: bool) -> Unimock {
    Unimock::new((
        UsersMock::user
            .next_call(matching!(&ACTOR))
            .returns(Ok(Some(User {
                id: ACTOR,
                email: "member@example.test".into(),
                name: "Member".into(),
                created_at: DateTime::UNIX_EPOCH,
            }))),
        AgentLoginsMock::save_agent_login
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, write: &AgentLoginWrite| {
                writes.lock().unwrap().push(AgentLoginWrite {
                    secret_key_id: write.secret_key_id.clone(),
                    secret: write.secret.clone(),
                    ..*write
                });
                if fail_write {
                    return Err(result::Error::DatabaseError(
                        DatabaseErrorKind::SerializationFailure,
                        Box::new("controlled serialization failure".to_owned()),
                    ))
                    .context("save sealed agent login");
                }
                Ok(())
            })),
    ))
}

fn is_serialization_failure(error: &Error) -> bool {
    let Error::Internal(source) = error else {
        return false;
    };
    source.source_chain().any(|source| {
        matches!(
            source.downcast_ref::<result::Error>(),
            Some(result::Error::DatabaseError(
                DatabaseErrorKind::SerializationFailure,
                _
            ))
        )
    })
}
