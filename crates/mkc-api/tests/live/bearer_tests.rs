//! Bearer admission, protocol negotiation and access checks through the live route.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::{Runtime, hash};
use mkc_auth::scopes::Scope;
use mkc_domain::ids::TokenId;
use mkc_domain::values::Role;
use mkc_store_interface::api_key::{ApiKey, KeyOwner};
use mkc_store_interface::grant::Grant;
use mkc_store_interface::oauth::{OAuthLogin, OAuthTokenPair};
use mkc_store_interface::store::Callback;
use tokio_tungstenite::connect_async;
use tungstenite::Message;
use tungstenite::http::header;
use uuid::Uuid;

use super::fixtures::{MEMBER, MEMBER_TOKEN, PRIVATE, PUBLIC, VISITOR};
use super::harness::{Harness, assert_notice, receive};
use super::route_tests::{assert_refusal, close_code};

const UNADMITTED_ORIGIN: &str = "https://unadmitted.example.com";

#[tokio::test]
async fn bearers_upgrade_without_an_admitted_origin_and_echo_only_the_live_protocol() {
    let Some(app) = Harness::start() else {
        return;
    };
    let oauth = seed_oauth(&app, TimeDelta::hours(1));
    let (_, personal) = seed_key(
        &app,
        1,
        KeyOwner::Personal(MEMBER),
        Scope::ProjectsRead,
        None,
    );
    let (_, project) = seed_key(
        &app,
        2,
        KeyOwner::Project(PRIVATE),
        Scope::ProjectsRead,
        None,
    );

    let mut oauth = app.open_bearer(PRIVATE, &oauth, None).await;
    let mut personal = app
        .open_bearer(PRIVATE, &personal, Some(UNADMITTED_ORIGIN))
        .await;
    let mut project = app.open_bearer(PRIVATE, &project, None).await;
    app.notice(PRIVATE);
    for socket in [&mut oauth, &mut personal, &mut project] {
        assert_notice(socket).await;
    }
}

#[tokio::test]
async fn bearer_refusals_require_scope_and_project_access_and_reject_mixed_credentials() {
    let Some(app) = Harness::start() else {
        return;
    };
    let (_, limited) = seed_key(&app, 1, KeyOwner::Project(PUBLIC), Scope::Publish, None);
    let (_, other) = seed_key(
        &app,
        2,
        KeyOwner::Project(PRIVATE),
        Scope::ProjectsRead,
        None,
    );
    let (_, current) = seed_key(
        &app,
        3,
        KeyOwner::Project(PUBLIC),
        Scope::ProjectsRead,
        None,
    );
    let mut mixed = app.bearer_request(PUBLIC, &current, Some(UNADMITTED_ORIGIN));
    mixed.headers_mut().insert(
        header::COOKIE,
        format!("mkc_session={MEMBER_TOKEN}").parse().unwrap(),
    );
    let mut missing_protocol = app.bearer_request(PUBLIC, &current, None);
    missing_protocol.headers_mut().insert(
        header::SEC_WEBSOCKET_PROTOCOL,
        format!("mokly.bearer.{current}").parse().unwrap(),
    );

    for (request, status, reason) in [
        (
            app.bearer_request(PUBLIC, &limited, None),
            403,
            "scope-missing",
        ),
        (app.bearer_request(PUBLIC, &other, None), 404, "not-found"),
        (mixed, 400, "validation-failed"),
        (missing_protocol, 400, "validation-failed"),
    ] {
        let path = request.uri().path().to_owned();
        let Err(tungstenite::Error::Http(response)) = connect_async(request).await else {
            panic!("expected an HTTP refusal for {reason}");
        };
        assert_refusal(
            &path,
            response.status().as_u16(),
            response.body().as_deref().unwrap(),
            status,
            reason,
        );
    }
}

#[tokio::test]
async fn bearer_sockets_close_after_the_credential_or_project_access_ends() {
    let Some(app) = Harness::start() else {
        return;
    };
    let now = app.clock.now();
    let check_after = TimeDelta::seconds(30);
    let owner = KeyOwner::Project(PUBLIC);
    let (revoked_id, revoked) = seed_key(&app, 1, owner, Scope::ProjectsRead, None);
    let (_, expired) = seed_key(&app, 2, owner, Scope::ProjectsRead, Some(now + check_after));
    let (_, current) = seed_key(&app, 3, owner, Scope::ProjectsRead, None);
    let oauth = seed_oauth(&app, check_after);
    let (_, personal) = seed_key(
        &app,
        4,
        KeyOwner::Personal(VISITOR),
        Scope::ProjectsRead,
        None,
    );
    let grant = Grant {
        id: Uuid::from_u128(9).into(),
        project_id: PUBLIC,
        user_id: VISITOR,
        role: Role::Reviewer,
        version: 1,
    };
    app.store
        .transaction(&mut Callback(&mut |queries| queries.insert_grant(&grant)))
        .unwrap();

    let mut closing = [
        (
            "revoked project key",
            app.open_bearer(PUBLIC, &revoked, None).await,
        ),
        (
            "expired project key",
            app.open_bearer(PUBLIC, &expired, None).await,
        ),
        (
            "expired OAuth token",
            app.open_bearer(PUBLIC, &oauth, None).await,
        ),
        (
            "personal key that lost project access",
            app.open_bearer(PUBLIC, &personal, None).await,
        ),
    ];
    let mut current = app.open_bearer(PUBLIC, &current, None).await;
    app.notice(PUBLIC);
    for (_, socket) in &mut closing {
        assert_notice(socket).await;
    }
    assert_notice(&mut current).await;

    app.store
        .transaction(&mut Callback(&mut |queries| {
            assert!(queries.revoke_api_key(owner, revoked_id, now)?);
            queries.delete_grant(grant.id)
        }))
        .unwrap();

    app.clock.advance(25);
    for (_, socket) in &mut closing {
        assert_eq!(receive(socket).await, Message::Ping(Default::default()));
    }
    assert_eq!(
        receive(&mut current).await,
        Message::Ping(Default::default())
    );
    app.clock.advance(5);
    for (case, socket) in &mut closing {
        assert_eq!(close_code(receive(socket).await), 4403, "{case}");
    }

    app.clock.advance(20);
    assert_eq!(
        receive(&mut current).await,
        Message::Ping(Default::default())
    );
    app.clock.wait_for_scheduled_deadline(60).await;
}

fn seed_key(
    app: &Harness,
    number: u128,
    owner: KeyOwner,
    scope: Scope,
    expires_at: Option<DateTime<Utc>>,
) -> (TokenId, String) {
    let secret = format!("mkc_{number:064x}");
    let id = TokenId(Uuid::from_u128(number));
    let key = ApiKey {
        id,
        owner,
        name: format!("Live test key {number}"),
        prefix: secret[..12].to_owned(),
        token_hash: hash(&secret),
        scopes: [scope].into_iter().collect(),
        project_ids: None,
        expires_at,
        created_at: app.clock.now(),
        last_used_at: None,
        revoked_at: None,
    };
    app.store
        .transaction(&mut Callback(&mut |queries| queries.insert_api_key(&key)))
        .unwrap();
    (id, secret)
}

fn seed_oauth(app: &Harness, access_lifetime: TimeDelta) -> String {
    let now = app.clock.now();
    let token = format!("mka_{}", "a".repeat(64));
    let login = OAuthLogin {
        id: Uuid::from_u128(1),
        user_id: MEMBER,
        client_id: "mokly-desktop".into(),
        scopes: [Scope::ProjectsRead].into_iter().collect(),
        device_label: None,
        created_at: now,
        last_used_at: Some(now),
        refresh_expires_at: Some(now + TimeDelta::days(30)),
        expires_at: now + TimeDelta::days(365),
        revoked_at: None,
    };
    let pair = OAuthTokenPair {
        access_hash: hash(&token),
        refresh_hash: hash("live-test-refresh"),
        login_id: login.id,
        access_expires_at: now + access_lifetime,
        refreshed_at: None,
    };
    app.store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_oauth_login(&login)?;
            queries.insert_oauth_token_pair(&pair)
        }))
        .unwrap();
    token
}
