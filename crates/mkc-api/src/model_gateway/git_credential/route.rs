//! The handler of the Git credential route and its place in front of the
//! embedded gateway.

use std::sync::Arc;

use axum::Router;
use axum::extract::State;
use axum::http::{HeaderMap, header};
use axum::response::Response;
use axum::routing::post;

use super::answer;
use super::credentials::{Credential, GitCredentials};

/// The router that serves `POST {path}` with `credentials`, and sends every
/// other request to `gateway`.
pub(crate) fn router(path: &str, credentials: Arc<dyn GitCredentials>, gateway: Router) -> Router {
    Router::new()
        .route(path, post(git_credential))
        .with_state(credentials)
        .fallback_service(gateway)
}

/// Answer one Git credential request of the runner.
async fn git_credential(
    State(credentials): State<Arc<dyn GitCredentials>>,
    headers: HeaderMap,
) -> Response {
    let Some(token) = bearer(&headers) else {
        return answer::invalid_turn();
    };
    match credentials.credential(token).await {
        Credential::Token(token) => answer::token(&token),
        Credential::NoGrant => answer::no_grant(),
        Credential::InvalidTurn => answer::invalid_turn(),
        Credential::Refused => answer::request_refused(),
        Credential::Unavailable => answer::login_unavailable(),
    }
}

/// The token of the one `Authorization: Bearer` header, if the request has
/// one that no `Connection` header names as hop-by-hop, as the gateway reads it.
fn bearer(headers: &HeaderMap) -> Option<&str> {
    if hop_by_hop_authorization(headers) {
        return None;
    }
    let mut values = headers.get_all(header::AUTHORIZATION).iter();
    let value = values.next()?.to_str().ok()?;
    if values.next().is_some() {
        return None;
    }
    let (scheme, token) = value.split_once(' ')?;
    (scheme.eq_ignore_ascii_case("Bearer") && !token.is_empty()).then_some(token)
}

/// Whether a `Connection` header names `Authorization`.
fn hop_by_hop_authorization(headers: &HeaderMap) -> bool {
    headers
        .get_all(header::CONNECTION)
        .iter()
        .filter_map(|values| values.to_str().ok())
        .flat_map(|values| values.split(','))
        .any(|name| {
            name.trim()
                .eq_ignore_ascii_case(header::AUTHORIZATION.as_str())
        })
}
