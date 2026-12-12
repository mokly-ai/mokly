//! Workspace roles, authentication, CSRF, CORS, and configuration gating.

use axum::body::Body;
use axum::http::{Method, Request, header};
use serde_json::json;
use tower::ServiceExt;

use crate::agent_sessions::tests::support::{ORIGIN, Reader, get, request};

use super::{ACCOUNT, KEY, fixture, item, put, remove, workspace};

#[tokio::test]
async fn all_workspace_roles_read_and_only_owners_and_admins_write() {
    let Some(fixture) = fixture(true, false) else {
        return;
    };
    let workspace = workspace();
    let target = item(&workspace);
    let body = json!({"kind":"api-key","apiKey":KEY});
    let view = json!({"agent":"claude","kind":"api-key","state":"ready"});
    assert_eq!(
        fixture
            .response(put(Reader::Owner, &target, &body), 200)
            .await,
        view
    );
    for (reader, can_write) in [
        (Reader::Owner, true),
        (Reader::Admin, true),
        (Reader::Member, false),
        (Reader::Reviewer, false),
    ] {
        assert_eq!(
            fixture.response(get(Some(reader), &workspace), 200).await,
            json!({"items":[view],"nextCursor":null})
        );
        let set_result = fixture
            .response(
                put(reader, &target, &body),
                if can_write { 200 } else { 403 },
            )
            .await;
        let remove_result = fixture
            .response(remove(reader, &target), if can_write { 204 } else { 403 })
            .await;
        let expected = if can_write {
            view.clone()
        } else {
            json!("permission-denied")
        };
        let set_outcome = if can_write {
            set_result
        } else {
            set_result["error"]["reason"].clone()
        };
        let remove_outcome = if can_write {
            remove_result
        } else {
            remove_result["error"]["reason"].clone()
        };
        assert_eq!(set_outcome, expected);
        assert_eq!(
            remove_outcome,
            if can_write { json!(null) } else { expected }
        );
        if can_write {
            fixture
                .response(put(Reader::Owner, &target, &body), 200)
                .await;
        }
    }
    for reader in [Reader::Outsider, Reader::DirectMember] {
        for request in [
            get(Some(reader), &workspace),
            put(reader, &target, &body),
            remove(reader, &target),
        ] {
            let error = fixture.response(request, 404).await;
            assert_eq!(error["error"]["reason"], "not-found");
        }
    }
    assert_eq!(
        fixture
            .response(get(Some(Reader::Owner), &workspace), 200)
            .await["items"],
        json!([view])
    );
}

#[tokio::test]
async fn every_login_route_requires_authentication_and_writes_require_csrf() {
    let Some(fixture) = fixture(true, false) else {
        return;
    };
    let workspace = workspace();
    for list in [ACCOUNT, &workspace] {
        let target = item(list);
        let requests = [
            get(None, list),
            request(Method::PUT, None, &target, false)
                .body(Body::empty())
                .unwrap(),
            request(Method::DELETE, None, &target, false)
                .body(Body::empty())
                .unwrap(),
        ];
        for request in requests {
            assert_eq!(
                fixture.response(request, 401).await["error"]["reason"],
                "unauthenticated"
            );
        }
        for method in [Method::PUT, Method::DELETE] {
            let request = request(method, Some(Reader::Owner), &target, false)
                .body(Body::empty())
                .unwrap();
            assert_eq!(
                fixture.response(request, 403).await["error"]["reason"],
                "csrf-rejected"
            );
        }
    }
}

#[tokio::test]
async fn absent_keys_disable_all_login_routes_and_the_configuration_flag() {
    let Some(fixture) = fixture(false, false) else {
        return;
    };
    let workspace = workspace();
    for list in [ACCOUNT, &workspace] {
        let target = item(list);
        for request in [
            get(None, list),
            request(Method::PUT, None, &target, false)
                .body(Body::from("malformed request"))
                .unwrap(),
            request(Method::DELETE, None, &target, false)
                .body(Body::empty())
                .unwrap(),
        ] {
            let error = fixture.response(request, 503).await;
            assert_eq!(error["error"]["reason"], "operation-unavailable");
        }
    }
    assert_eq!(
        fixture.response(get(None, "/v1/configuration"), 200).await["agentLogins"],
        false
    );
}

#[tokio::test]
async fn configured_logins_advertise_availability_and_allow_browser_put() {
    let Some(fixture) = fixture(true, false) else {
        return;
    };
    assert_eq!(
        fixture.response(get(None, "/v1/configuration"), 200).await["agentLogins"],
        true
    );
    let preflight = Request::builder()
        .method(Method::OPTIONS)
        .uri(item(ACCOUNT))
        .header(header::ORIGIN, ORIGIN)
        .header(header::ACCESS_CONTROL_REQUEST_METHOD, "PUT")
        .header(
            header::ACCESS_CONTROL_REQUEST_HEADERS,
            "content-type,x-csrf-token",
        )
        .body(Body::empty())
        .unwrap();
    let response = fixture.router.oneshot(preflight).await.unwrap();
    assert_eq!(response.status().as_u16(), 200);
    assert_eq!(
        response.headers()[header::ACCESS_CONTROL_ALLOW_ORIGIN],
        ORIGIN
    );
    let methods = response.headers()[header::ACCESS_CONTROL_ALLOW_METHODS]
        .to_str()
        .unwrap();
    assert!(methods.split(',').any(|method| method.trim() == "PUT"));
}
