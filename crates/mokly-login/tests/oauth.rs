//! Login and rotation through the public client and local OAuth routes.

mod support;

use std::fs;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::sync::Arc;

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use mokly_login::{
    Client, CredentialStore, Error, Logout, Operation, Receiver, Secrets, SignIn, Store,
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use url::Url;

use support::{Browser, Flow, NeverStop, Responses, Server, requested_parameters};

const OPTIONS: SignIn<'static> = SignIn {
    extra_scopes: Some("builds:read,builds:write,publish"),
    device_label: Some("Dev laptop"),
    no_browser: false,
};

#[tokio::test]
async fn terminal_browser_ignores_wrong_state_and_exchanges_the_returned_code() {
    let mut server = Server::start(Responses::default()).await;
    let directory = tempfile::tempdir().unwrap();
    let store = Arc::new(Store::in_directory(directory.path().into()));
    let client = Client::new(store.clone()).unwrap();
    let browser = Browser::new(Flow::Loopback);
    let mut secrets = Secrets::default();
    let login = client
        .sign_in(&server.receiver, &OPTIONS, &browser, &mut secrets)
        .await
        .expect("browser sign-in must complete without reading from the terminal");
    assert_eq!(login.account(), Some("operator@example.com"));
    assert_eq!(login.login_expires_at(), Some("2027-12-11T12:00:00Z"));
    assert_eq!(login.scope(), "projects:read publications:read publish");
    let page = browser.page().await;
    assert!(page.contains("Return to the terminal"), "{page}");
    assert!(!page.contains("browser-code"), "{page}");
    let authorization = browser.authorization();
    let parameters = requested_parameters(&authorization);
    assert_eq!(
        parameters["scope"],
        "projects:read publications:read publish builds:read builds:write",
    );
    assert_eq!(parameters["response_type"], "code");
    assert_eq!(parameters["client_id"], "mokly-cli");
    assert_eq!(parameters["device_label"], "Dev laptop");
    assert_eq!(parameters["code_challenge_method"], "S256");
    let redirect = Url::parse(&parameters["redirect_uri"]).unwrap();
    assert_eq!(redirect.host_str(), Some("127.0.0.1"));
    assert_eq!(redirect.path(), "/callback");
    let grant = server.next_form().await;
    assert_eq!(grant["grant_type"], "authorization_code");
    assert_eq!(grant["client_id"], "mokly-cli");
    assert_eq!(grant["code"], "browser-code");
    assert_eq!(grant["redirect_uri"], parameters["redirect_uri"]);
    assert_eq!(
        parameters["code_challenge"],
        URL_SAFE_NO_PAD.encode(Sha256::digest(&grant["code_verifier"])),
    );
    assert_eq!(grant["code_verifier"].len(), 43);
    assert_eq!(parameters["state"].len(), 43);
    assert_ne!(parameters["state"], grant["code_verifier"]);
    assert_eq!(
        store
            .read(&server.receiver, &mut Secrets::default())
            .unwrap()
            .unwrap()
            .access_token(),
        "access-first",
    );
    assert!(!format!("{login:?}").contains("access-first"));
    #[cfg(unix)]
    assert_eq!(
        fs::metadata(directory.path().join("credentials.json"))
            .unwrap()
            .permissions()
            .mode()
            & 0o777,
        0o600,
    );
}

#[tokio::test]
async fn pasted_code_uses_the_authorization_origin_and_refresh_saves_the_rotated_pair() {
    let mut server = Server::start(Responses::default()).await;
    let directory = tempfile::tempdir().unwrap();
    let store = Arc::new(Store::in_directory(directory.path().into()));
    let client = Client::new(store.clone()).unwrap();
    let browser = Browser::new(Flow::OpenerFails);
    let mut secrets = Secrets::default();
    client
        .sign_in(&server.receiver, &OPTIONS, &browser, &mut secrets)
        .await
        .unwrap();
    let authorization = browser.authorization();
    let params = requested_parameters(&authorization);
    let redirect = Url::parse(&params["redirect_uri"]).unwrap();
    assert_eq!(redirect.host_str(), Some("localhost"));
    assert_eq!(redirect.path(), "/oauth/code");
    assert_eq!(redirect.origin(), authorization.origin());
    let grant = server.next_form().await;
    assert_eq!(grant["redirect_uri"], params["redirect_uri"]);
    assert_eq!(grant["code"], "pasted-code");
    let login = client
        .refresh(&server.receiver, &mut secrets, &NeverStop)
        .await
        .unwrap()
        .unwrap();
    let refresh = server.next_form().await;
    assert_eq!(refresh["grant_type"], "refresh_token");
    assert_eq!(refresh["refresh_token"], "refresh-first");
    assert_eq!(refresh["client_id"], "mokly-cli");
    assert_eq!(login.access_token(), "access-next");
    let saved = store.read(&server.receiver, &mut secrets).unwrap().unwrap();
    assert_eq!(saved.access_token(), "access-next");
    for token in [
        "access-first",
        "refresh-first",
        "access-next",
        "refresh-next",
    ] {
        assert!(
            secrets.values().any(|value| value == token),
            "missing a token"
        );
    }
    let logout = client.logout(&server.receiver, &mut secrets).await.unwrap();
    assert!(matches!(
        logout,
        Logout::SignedOut {
            revoke_warning: Some(Error::Http {
                operation: Operation::Revoke,
                status: 503
            })
        }
    ));
    let revoke = server.next_form().await;
    assert_eq!(revoke["token"], "refresh-next");
    assert_eq!(revoke["token_type_hint"], "refresh_token");
    assert_eq!(revoke["client_id"], "mokly-cli");
    assert!(matches!(
        store.read(&server.receiver, &mut secrets),
        Ok(None)
    ));
}

#[tokio::test]
async fn mismatched_discovery_issuer_stops_before_opening_a_browser() {
    let server = Server::start(Responses {
        issuer: Some("https://another.example.com"),
        ..Responses::default()
    })
    .await;
    let directory = tempfile::tempdir().unwrap();
    let store = Arc::new(Store::in_directory(directory.path().into()));
    let client = Client::new(store).unwrap();
    let browser = Browser::new(Flow::None);
    let result = client
        .sign_in(
            &server.receiver,
            &OPTIONS,
            &browser,
            &mut Secrets::default(),
        )
        .await;
    assert!(matches!(result, Err(Error::Issuer)));
}

#[tokio::test]
async fn authorization_denial_stops_without_exchanging_or_saving_a_code() {
    let mut server = Server::start(Responses::default()).await;
    let directory = tempfile::tempdir().unwrap();
    let store = Arc::new(Store::in_directory(directory.path().into()));
    let client = Client::new(store.clone()).unwrap();
    let browser = Browser::new(Flow::Denied);
    let mut secrets = Secrets::default();
    let result = client
        .sign_in(&server.receiver, &OPTIONS, &browser, &mut secrets)
        .await;
    assert!(matches!(result, Err(Error::Authorization(reason)) if reason == "access_denied"));
    assert!(browser.page().await.contains("Return to the terminal"));
    assert!(server.no_form_arrived());
    assert!(matches!(
        store.read(&server.receiver, &mut secrets),
        Ok(None)
    ));
}

#[tokio::test]
async fn discovery_refuses_a_remote_http_token_endpoint_before_opening_a_browser() {
    let mut server = Server::start(Responses {
        token_endpoint: Some("http://receiver.example.test/oauth/token"),
        ..Responses::default()
    })
    .await;
    let directory = tempfile::tempdir().unwrap();
    let store = Arc::new(Store::in_directory(directory.path().into()));
    let client = Client::new(store).unwrap();
    let browser = Browser::new(Flow::Denied);
    let result = client
        .sign_in(
            &server.receiver,
            &OPTIONS,
            &browser,
            &mut Secrets::default(),
        )
        .await;
    assert!(!browser.opened_browser(), "sign-in continued: {result:?}");
    assert!(matches!(result, Err(Error::DiscoveryEndpoint)));
    assert_eq!(
        result.unwrap_err().to_string(),
        "OAuth discovery returned an invalid endpoint URL. Use HTTPS for remote endpoints.",
    );
    assert!(server.no_form_arrived());
}

#[tokio::test]
async fn sign_in_and_refresh_use_context_scope_when_token_fields_are_omitted() {
    let server = Server::start(Responses {
        tokens: Some(|suffix| {
            json!({
                "access_token": format!("access-{suffix}"),
                "refresh_token": format!("refresh-{suffix}"),
                "token_type": "Bearer",
            })
            .to_string()
        }),
        ..Responses::default()
    })
    .await;
    let directory = tempfile::tempdir().unwrap();
    let store = Arc::new(Store::in_directory(directory.path().into()));
    let client = Client::new(store).unwrap();
    let mut secrets = Secrets::default();
    let options = SignIn {
        no_browser: true,
        ..OPTIONS
    };
    let browser = Browser::new(Flow::Manual);
    let first = client
        .sign_in(&server.receiver, &options, &browser, &mut secrets)
        .await
        .expect("the response can omit scope and expires_in");
    assert_eq!(
        first.scope(),
        "projects:read publications:read publish builds:read builds:write"
    );
    let next = client
        .refresh(&server.receiver, &mut secrets, &NeverStop)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(next.access_token(), "access-next");
    assert_eq!(
        next.scope(),
        "projects:read publications:read publish builds:read builds:write"
    );
    let saved: Value =
        serde_json::from_slice(&fs::read(directory.path().join("credentials.json")).unwrap())
            .unwrap();
    let entry = saved[server.receiver.origin()].as_object().unwrap();
    assert_eq!(
        entry["scope"],
        "projects:read publications:read publish builds:read builds:write"
    );
    assert!(!entry.contains_key("expires_in"));
}

#[test]
fn full_plan_endpoint_overrides_the_environment_and_keeps_only_its_origin() {
    let receiver = Receiver::resolve(
        Some("https://EXAMPLE.com:443/plan?q=1"),
        Some("https://other.example.com"),
    )
    .unwrap();
    assert_eq!(receiver.origin(), "https://example.com");
    assert!(matches!(
        Receiver::resolve(None, Some("")),
        Err(Error::Endpoint)
    ));
}
