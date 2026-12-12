//! Grant admission order and the persisted scope of an issued screen credential.

use std::sync::Arc;

use axum::body::{Body, to_bytes};
use axum::http::{Method, header};
use chrono::{DateTime, TimeDelta, Utc};
use diesel::prelude::*;
use mkc_config::mokly_keys::MoklyKey;
use mkc_db::schema::screen_grants::screen_grants;
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor};
use mkc_store_interface::store::Callback;
use sha2::{Digest, Sha256};
use tower::ServiceExt;
use uuid::Uuid;

use super::fixture_records::now;
use super::runtime::test_runtime;
use super::settings::TitleSetup;
use super::support::{Fixture, OTHER, PROJECT, Reader, action, branches, factory, request};

#[tokio::test]
async fn screen_grant_checks_reader_origin_csrf_body_and_project_before_issuing() {
    let fixture = Fixture::build(
        factory(Arc::new(test_runtime(false))),
        None,
        Vec::new(),
        false,
        TitleSetup::off(),
        MoklyKey::Off,
        false,
    )
    .expect("the screen grant route test requires Postgres");
    let branch = Uuid::from_u128(400);
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            assert!(queries.insert_agent_branch(&AgentBranch {
                id: branch,
                project_id: PROJECT,
                name: "owner/lisbon-7k2q".into(),
                start_branch: "main".into(),
                creator: SessionActor {
                    id: Reader::Owner.id(),
                    name: Reader::Owner.name().into(),
                },
                created_at: now(),
            })?);
            Ok(())
        }))
        .unwrap();
    let path = format!("{}/{branch}/screen-grants", branches(PROJECT));
    for (reader, csrf, foreign, bytes, status, reason) in [
        (None, false, false, "{}", 401, "unauthenticated"),
        (
            Some(Reader::Reviewer),
            false,
            false,
            "{}",
            403,
            "csrf-rejected",
        ),
        (
            Some(Reader::Reviewer),
            true,
            true,
            "{}",
            403,
            "csrf-rejected",
        ),
        (
            Some(Reader::Outsider),
            true,
            false,
            "{}",
            400,
            "validation-failed",
        ),
        (Some(Reader::Outsider), true, false, "", 404, "not-found"),
    ] {
        let mut input = request(Method::POST, reader, &path, csrf)
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(bytes))
            .unwrap();
        if foreign {
            input
                .headers_mut()
                .insert(header::ORIGIN, "https://other.example".parse().unwrap());
        }
        let response = fixture.router.clone().oneshot(input).await.unwrap();
        assert_eq!(response.status().as_u16(), status, "{reason}");
        let body = to_bytes(response.into_body(), 4096).await.unwrap();
        let body: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(body["error"]["reason"], reason);
    }

    for path in [
        format!("{}/{branch}/screen-grants", branches(OTHER)),
        format!("{}/{}/screen-grants", branches(PROJECT), Uuid::nil()),
    ] {
        let denied = fixture.response(action(Reader::Reviewer, &path), 404).await;
        assert_eq!(denied["error"]["reason"], "not-found");
    }

    let granted = fixture.response(action(Reader::Reviewer, &path), 201).await;
    let origin = format!("https://s-{branch}.catalogues.example.net");
    assert_eq!(granted["exchangeUrl"], format!("{origin}/_access"));
    assert_eq!(granted["screensUrl"], format!("{origin}/"));
    let secret = granted["grant"].as_str().unwrap();
    assert_eq!(secret.len(), 64);
    assert!(
        secret
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    );
    let records = screen_grants::table
        .select((
            screen_grants::digest,
            screen_grants::agent_branch_id,
            screen_grants::user_id,
            screen_grants::expires_at,
        ))
        .load::<(String, Uuid, Uuid, DateTime<Utc>)>(&mut fixture.connection())
        .unwrap();
    let digest: String = Sha256::digest(secret.as_bytes())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    assert_eq!(
        records,
        [(
            digest,
            branch,
            Reader::Reviewer.id().0,
            now() + TimeDelta::seconds(60)
        )]
    );
}
