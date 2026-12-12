//! Optional operations expose no request-validation detail when unconfigured.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::Arc;

use mkc_auth::error::Error;
use mkc_auth::scopes::Scope;
use mkc_auth::service::{AuthenticatorMock, SessionIdentity};
use mkc_domain::client_origins::ClientOrigin;
use rpc_error::RpcError;
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::action::Action;
use crate::dispatch::{ApiDispatcher, DispatchOutcome, Dispatcher, Request};
use crate::error::ApiError;
use crate::github::service::GitHubIntegration;
use crate::operation::Operation;
use crate::payload::{Payload, Reply};
use crate::platform::service::ExecutePlatformMock;
use crate::sign_in_error::SignInError;
use crate::views::account::UserView;

#[path = "dispatch_fixture.rs"]
mod fixture;

#[path = "agent_scope_tests.rs"]
mod agent_scope_tests;

use fixture::{
    dispatcher, identity, invalid_credential_requests, optional_operations, request, valid_body,
};

const APP_ORIGIN: &str = "https://app.example.com";

#[test]
fn account_update_refuses_credential_with_only_read_scope() {
    let mut limited = identity();
    limited.scopes = [Scope::AccountRead].into_iter().collect();
    let dispatcher = account_dispatcher(limited);
    let Err(error) = dispatcher.dispatch(account_update()) else {
        panic!("account update accepted a credential without account:write");
    };
    let error = RpcError::from(error);
    assert_eq!(error.reason(), "scope-missing");
    assert_eq!(error.status_code_u16(), 403);
}

#[test]
fn browser_session_reaches_scoped_account_update() {
    let session = identity();
    let actor = session.user.id;
    let mut dispatcher = account_dispatcher(session);
    dispatcher.platform = Arc::new(Unimock::new(
        ExecutePlatformMock
            .some_call(matching!((_, Action::Account(_), _)))
            .answers_arc(Arc::new(move |_, user, _, _| {
                assert_eq!(user.user_id(), Some(actor));
                Ok(Reply::ok(Payload::User(UserView {
                    id: actor,
                    name: "Updated".to_owned(),
                    email: "person@example.com".to_owned(),
                    github_connected: false,
                    github_token_usable: false,
                })))
            }))
            .once(),
    ));
    let outcome = dispatcher.dispatch(account_update()).unwrap();
    let DispatchOutcome::Reply(reply) = outcome else {
        panic!("account update did not produce a reply");
    };
    assert!(matches!(reply.payload, Payload::User(user) if user.id == actor));
    assert_eq!(reply.status, 200);
}

fn account_dispatcher(credential: SessionIdentity) -> ApiDispatcher {
    let auth = Unimock::new((
        AuthenticatorMock::authenticate
            .each_call(matching!("session"))
            .answers_arc(Arc::new(move |_, _| Ok(credential.clone()))),
        AuthenticatorMock::csrf
            .each_call(matching!(_, Some(APP_ORIGIN), Some("csrf")))
            .answers(&|_, _, _, _| Ok(ClientOrigin::App)),
    ));
    dispatcher(Arc::new(auth), None)
}

fn account_update() -> Request {
    request(
        Operation::UpdateAccount,
        br#"{"name":"Updated"}"#.to_vec(),
        Some(APP_ORIGIN),
        Some("csrf"),
    )
}

#[test]
fn unconfigured_optional_operations_precede_request_validation() {
    let auth = Unimock::new(
        AuthenticatorMock::preview_sign_in_available
            .each_call(matching!())
            .returns(false),
    );
    let dispatcher = dispatcher(Arc::new(auth), None);
    let operations = optional_operations();
    assert_eq!(operations.len(), 26);
    for operation in operations
        .into_iter()
        .chain([Operation::OpenAgentBranchPullRequest])
    {
        let valid_body = valid_body(operation);
        for (body, origin, csrf) in [
            (b"{".to_vec(), Some(APP_ORIGIN), Some("csrf")),
            (valid_body.clone(), None, Some("csrf")),
            (
                valid_body.clone(),
                Some("https://wrong.example.com"),
                Some("csrf"),
            ),
            (valid_body, Some(APP_ORIGIN), None),
        ] {
            assert!(
                matches!(
                    dispatcher.dispatch(request(operation, body, origin, csrf)),
                    Err(ApiError::OperationUnavailable)
                ),
                "{operation:?} must be unavailable before request validation"
            );
        }
        for request in invalid_credential_requests(operation) {
            assert!(
                matches!(
                    dispatcher.dispatch(request),
                    Err(ApiError::OperationUnavailable)
                ),
                "{operation:?} must be unavailable before checking credential headers"
            );
        }
    }
}

#[test]
fn configured_preview_checks_origin_before_decoding_the_body() {
    let auth = Unimock::new((
        AuthenticatorMock::preview_sign_in_available
            .each_call(matching!())
            .returns(true),
        AuthenticatorMock::origin
            .next_call(matching!(None))
            .returns(Err(Error::CsrfFailed)),
        AuthenticatorMock::origin
            .next_call(matching!(Some(APP_ORIGIN)))
            .returns(Ok(ClientOrigin::App)),
    ));
    let dispatcher = dispatcher(Arc::new(auth), None);
    assert!(matches!(
        dispatcher.dispatch(request(
            Operation::VerifyPreviewSignIn,
            b"{".to_vec(),
            None,
            None,
        )),
        Err(ApiError::CsrfRejected)
    ));
    assert!(matches!(
        dispatcher.dispatch(request(
            Operation::VerifyPreviewSignIn,
            b"{".to_vec(),
            Some(APP_ORIGIN),
            None,
        )),
        Err(ApiError::ValidationFailed)
    ));
}

#[tokio::test]
async fn configured_preview_passes_password_at_the_utf8_limit_unchanged() {
    let password = format!(" {} ", "é".repeat(511));
    let body = serde_json::to_vec(&json!({"password": password})).unwrap();
    let auth = Unimock::new((
        AuthenticatorMock::preview_sign_in_available
            .each_call(matching!())
            .returns(true),
        AuthenticatorMock::origin
            .each_call(matching!(Some(APP_ORIGIN)))
            .answers(&|_, _| Ok(ClientOrigin::App)),
        AuthenticatorMock::preview
            .each_call(matching!((previous, "127.0.0.1") if previous.as_deref() == Some("session")))
            .answers_arc(Arc::new(move |_, _, _| {
                let password = password.clone();
                Ok(Box::new(move |supplied| {
                    assert_eq!(supplied, password);
                    Err(Error::InvalidLink)
                }))
            })),
    ));
    let dispatcher = dispatcher(Arc::new(auth), None);
    let result = dispatcher
        .dispatch(request(
            Operation::VerifyPreviewSignIn,
            body,
            Some(APP_ORIGIN),
            None,
        ))
        .unwrap()
        .finish()
        .await;
    assert!(
        matches!(result, Err(ApiError::SignIn(SignInError::MagicLinkInvalid))),
        "{:?}",
        result.err()
    );
}

#[test]
fn configured_github_checks_origin_and_body_as_before() {
    let auth = Unimock::new((
        AuthenticatorMock::origin
            .next_call(matching!(None))
            .returns(Err(Error::CsrfFailed)),
        AuthenticatorMock::origin
            .next_call(matching!(Some(APP_ORIGIN)))
            .returns(Ok(ClientOrigin::App)),
    ));
    let github: Arc<dyn GitHubIntegration> = Arc::new(Unimock::new(()));
    let dispatcher = dispatcher(Arc::new(auth), Some(github));
    assert!(matches!(
        dispatcher.dispatch(request(
            Operation::StartGitHubSignIn,
            b"{".to_vec(),
            None,
            None,
        )),
        Err(ApiError::CsrfRejected)
    ));
    assert!(matches!(
        dispatcher.dispatch(request(
            Operation::StartGitHubSignIn,
            b"{".to_vec(),
            Some(APP_ORIGIN),
            None,
        )),
        Err(ApiError::ValidationFailed)
    ));
}

#[test]
fn configured_github_checks_csrf_before_decoding_the_body() {
    let identity = identity();
    let auth = Unimock::new((
        AuthenticatorMock::authenticate
            .each_call(matching!("session"))
            .answers_arc(Arc::new(move |_, _| Ok(identity.clone()))),
        AuthenticatorMock::csrf
            .next_call(matching!(_, Some(APP_ORIGIN), None))
            .returns(Err(Error::CsrfFailed)),
        AuthenticatorMock::csrf
            .next_call(matching!(_, Some(APP_ORIGIN), Some("csrf")))
            .returns(Ok(ClientOrigin::App)),
    ));
    let github: Arc<dyn GitHubIntegration> = Arc::new(Unimock::new(()));
    let dispatcher = dispatcher(Arc::new(auth), Some(github));
    assert!(matches!(
        dispatcher.dispatch(request(
            Operation::ConnectGitHub,
            b"{".to_vec(),
            Some(APP_ORIGIN),
            None,
        )),
        Err(ApiError::CsrfRejected)
    ));
    assert!(matches!(
        dispatcher.dispatch(request(
            Operation::ConnectGitHub,
            b"{".to_vec(),
            Some(APP_ORIGIN),
            Some("csrf"),
        )),
        Err(ApiError::ValidationFailed)
    ));
}

#[test]
fn configured_webhook_still_requires_its_headers() {
    let github: Arc<dyn GitHubIntegration> = Arc::new(Unimock::new(()));
    let dispatcher = dispatcher(Arc::new(Unimock::new(())), Some(github));
    let mut request = request(Operation::ReceiveGitHubWebhook, b"{}".to_vec(), None, None);
    request.webhook = None;
    assert!(matches!(
        dispatcher.dispatch(request),
        Err(ApiError::ValidationFailed)
    ));
}
