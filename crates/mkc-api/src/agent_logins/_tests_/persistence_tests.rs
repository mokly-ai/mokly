//! The HTTP write seals the submitted credential for the actual stored login.

use std::array;

use chrono::DateTime;
use diesel::prelude::*;
use mkc_db::schema::agent_logins::agent_logins;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::{AgentLoginKind, AgentLoginOwner};
use serde_json::{Value, json};
use uuid::Uuid;

use crate::agent_logins::service::associated_data;
use crate::agent_sessions::tests::support::{Fixture, Reader, get};
use crate::secret_sealing::{Error, KeyRing};

use super::{ACCOUNT, ENDPOINT, KEY, KEY_ID, TOKEN, fixture, item, put, remove, workspace};

#[tokio::test]
async fn personal_login_crud_returns_only_metadata_and_seals_for_the_saved_row() {
    let Some(fixture) = fixture(true, false) else {
        return;
    };
    let owner = AgentLoginOwner::User(Reader::Owner.id());
    let target = item(ACCOUNT);
    let body = json!({"kind":"endpoint","url":ENDPOINT,"apiKey":KEY});
    let endpoint = json!({"agent":"claude","kind":"endpoint","state":"ready"});
    assert_eq!(
        fixture
            .response(put(Reader::Owner, &target, &body), 200)
            .await,
        endpoint
    );
    assert_eq!(
        fixture
            .response(get(Some(Reader::Owner), ACCOUNT), 200)
            .await,
        json!({"items":[endpoint],"nextCursor":null})
    );
    assert_eq!(
        fixture
            .response(get(Some(Reader::Admin), ACCOUNT), 200)
            .await,
        json!({"items":[],"nextCursor":null})
    );

    let first = stored(&fixture, owner);
    assert_eq!(first.1, KEY_ID);
    for value in [KEY, ENDPOINT] {
        assert!(
            !first
                .2
                .windows(value.len())
                .any(|window| window == value.as_bytes())
        );
    }
    let keys = KeyRing::new([(KEY_ID.into(), array::from_fn(|i| i as u8))])
        .unwrap()
        .unwrap();
    let agent = SessionAgent::Claude;
    let data = associated_data(first.0, owner, agent, AgentLoginKind::Endpoint);
    let opened = keys.open(&first.1, data.as_bytes(), &first.2).unwrap();
    assert_eq!(
        serde_json::from_slice::<Value>(opened.expose()).unwrap(),
        json!({"url":ENDPOINT,"apiKey":KEY})
    );
    for data in [
        associated_data(Uuid::nil(), owner, agent, AgentLoginKind::Endpoint),
        associated_data(
            first.0,
            AgentLoginOwner::Organization(Reader::Owner.id().0.into()),
            agent,
            AgentLoginKind::Endpoint,
        ),
        associated_data(
            first.0,
            AgentLoginOwner::User(Reader::Admin.id()),
            agent,
            AgentLoginKind::Endpoint,
        ),
        associated_data(first.0, owner, agent, AgentLoginKind::ApiKey),
    ] {
        assert!(matches!(
            keys.open(&first.1, data.as_bytes(), &first.2),
            Err(Error::Open)
        ));
    }

    let marked = diesel::update(agent_logins::table.find(first.0))
        .set((
            agent_logins::refused_at.eq(DateTime::UNIX_EPOCH),
            agent_logins::refusal.eq("unauthorized"),
        ))
        .execute(&mut fixture.connection())
        .unwrap();
    assert_eq!(marked, 1);
    assert_eq!(
        fixture
            .response(get(Some(Reader::Owner), ACCOUNT), 200)
            .await,
        json!({"items":[{"agent":"claude","kind":"endpoint","state":"refused"}],"nextCursor":null})
    );

    let new_key = "replacement-secret";
    let body = json!({"kind":"api-key","apiKey":new_key});
    let api_key = json!({"agent":"claude","kind":"api-key","state":"ready"});
    assert_eq!(
        fixture
            .response(put(Reader::Owner, &target, &body), 200)
            .await,
        api_key
    );
    let replaced = stored(&fixture, owner);
    assert_ne!(replaced.0, first.0);
    assert_eq!(
        agent_logins::table
            .find(first.0)
            .select(agent_logins::id)
            .first::<Uuid>(&mut fixture.connection())
            .optional()
            .unwrap(),
        None
    );
    assert_ne!(&replaced.2[..12], &first.2[..12]);
    let data = associated_data(replaced.0, owner, agent, AgentLoginKind::ApiKey);
    let opened = keys
        .open(&replaced.1, data.as_bytes(), &replaced.2)
        .unwrap();
    assert_eq!(
        serde_json::from_slice::<Value>(opened.expose()).unwrap(),
        json!({"apiKey":new_key})
    );

    let second_key = "second-replacement-secret";
    let second_body = json!({"kind":"api-key","apiKey":second_key});
    assert_eq!(
        fixture
            .response(put(Reader::Owner, &target, &second_body), 200)
            .await,
        api_key
    );
    let (id, key_id, sealed) = stored(&fixture, owner);
    assert_ne!(id, replaced.0);
    assert_eq!(
        agent_logins::table
            .find(replaced.0)
            .select(agent_logins::id)
            .first::<Uuid>(&mut fixture.connection())
            .optional()
            .unwrap(),
        None
    );
    let data = associated_data(id, owner, agent, AgentLoginKind::ApiKey);
    let opened = keys.open(&key_id, data.as_bytes(), &sealed).unwrap();
    assert_eq!(
        serde_json::from_slice::<Value>(opened.expose()).unwrap(),
        json!({"apiKey":second_key})
    );

    for _ in 0..2 {
        fixture.response(remove(Reader::Owner, &target), 204).await;
    }
    assert_eq!(
        fixture
            .response(get(Some(Reader::Owner), ACCOUNT), 200)
            .await,
        json!({"items":[],"nextCursor":null})
    );
    fixture
        .response(put(Reader::Owner, &target, &body), 200)
        .await;
    let reconnected = stored(&fixture, owner).0;
    assert_ne!(reconnected, first.0);
    assert_ne!(reconnected, replaced.0);
    assert_ne!(reconnected, id);
}

#[tokio::test]
async fn the_account_seals_a_subscription_token_and_the_workspace_refuses_it() {
    let Some(fixture) = fixture(true, false) else {
        return;
    };
    let token = format!("{TOKEN}{}", "~".repeat(4096 - TOKEN.len()));
    let body = json!({"kind":"subscription","token":token});
    let account = item(ACCOUNT);
    let workspace = workspace();
    let view = json!({"agent":"claude","kind":"subscription","state":"ready"});

    assert_eq!(
        fixture
            .response(put(Reader::Owner, &account, &body), 200)
            .await,
        view
    );
    let owner = AgentLoginOwner::User(Reader::Owner.id());
    let (id, key_id, sealed) = stored(&fixture, owner);
    let data = associated_data(
        id,
        owner,
        SessionAgent::Claude,
        AgentLoginKind::Subscription,
    );
    let keys = KeyRing::new([(KEY_ID.into(), array::from_fn(|i| i as u8))])
        .unwrap()
        .unwrap();
    let opened = keys.open(&key_id, data.as_bytes(), &sealed).unwrap();
    assert_eq!(
        serde_json::from_slice::<Value>(opened.expose()).unwrap(),
        json!({"token":token})
    );
    assert_eq!(
        fixture
            .response(get(Some(Reader::Owner), ACCOUNT), 200)
            .await,
        json!({"items":[view],"nextCursor":null})
    );

    let error = fixture
        .response(put(Reader::Owner, &item(&workspace), &body), 400)
        .await;
    assert_eq!(error["error"]["reason"], "validation-failed");
    assert!(!error.to_string().contains(TOKEN));
    assert_eq!(
        fixture
            .response(get(Some(Reader::Owner), &workspace), 200)
            .await,
        json!({"items":[],"nextCursor":null})
    );
}

fn stored(fixture: &Fixture, owner: AgentLoginOwner) -> (Uuid, String, Vec<u8>) {
    let (kind, id) = owner.subject();
    agent_logins::table
        .filter(agent_logins::subject_kind.eq(kind))
        .filter(agent_logins::subject_id.eq(id))
        .filter(agent_logins::agent.eq("claude"))
        .select((
            agent_logins::id,
            agent_logins::secret_key_id,
            agent_logins::secret,
        ))
        .first(&mut fixture.connection())
        .unwrap()
}
