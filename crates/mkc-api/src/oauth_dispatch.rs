//! OAuth routes with browser approval and public form endpoints.

use std::result;

use mkc_auth::error::{self, Error};
use mkc_auth::identity::Identity;

use crate::dispatch::{ApiDispatcher, Request};
use crate::endpoints::body;
use crate::error::{ApiError, Result};
use crate::oauth_form::OAuthForm;
use crate::operation::Operation;
use crate::pagination::parse_query;
use crate::payload::{Page, Payload, Reply};
use crate::platform;
use crate::upload::uuid;
use crate::viewer::cursor::{self, Key, OAuthLoginKey, Scope};
use crate::views::oauth::{
    AuthorizationCodeView, AuthorizationInput, OAuthErrorCode, OAuthErrorView, OAuthLoginView,
};

impl ApiDispatcher {
    pub(crate) fn dispatch_oauth(&self, request: &Request) -> Result<Reply> {
        match request.operation {
            Operation::GetOAuthDiscovery => Ok(Reply::ok(Payload::OAuthDiscovery(
                self.oauth_discovery.clone(),
            ))),
            Operation::IssueOAuthAuthorization => self.issue_oauth_authorization(request),
            Operation::ExchangeOAuthToken | Operation::RevokeOAuthToken => self.oauth_form(request),
            Operation::ListOAuthLogins | Operation::RevokeOAuthLogin => self.oauth_logins(request),
            _ => Err(ApiError::OperationUnavailable),
        }
    }

    fn issue_oauth_authorization(&self, request: &Request) -> Result<Reply> {
        if request.bearer().is_some() {
            return Err(ApiError::ValidationFailed);
        }
        let identity = self.authorize_request(request)?;
        let session = identity
            .as_ref()
            .and_then(Identity::session)
            .ok_or(ApiError::Unauthenticated)?;
        if request.body.iter().find(|byte| !byte.is_ascii_whitespace()) != Some(&b'{') {
            return Err(ApiError::ValidationFailed);
        }
        let input: AuthorizationInput = body(&request.body)?;
        let code = self
            .auth
            .oauth_authorize(session, input.request(), &request.peer)?;
        Ok(Reply::created(Payload::OAuthAuthorization(
            AuthorizationCodeView { code },
        )))
    }

    fn oauth_form(&self, request: &Request) -> Result<Reply> {
        let result = self.run_oauth_form(request);
        match result {
            Ok(Ok(reply)) => Ok(reply),
            Err(code) => Ok(form_error(code, None)),
            Ok(Err(Error::InvalidOAuthClient)) => {
                Ok(form_error(OAuthErrorCode::InvalidClient, None))
            }
            Ok(Err(Error::InvalidOAuthGrant)) => Ok(form_error(OAuthErrorCode::InvalidGrant, None)),
            Ok(Err(Error::UnsupportedOAuthGrant)) => {
                Ok(form_error(OAuthErrorCode::UnsupportedGrantType, None))
            }
            Ok(Err(Error::RateLimited(seconds))) => Ok(form_error(
                OAuthErrorCode::TemporarilyUnavailable,
                Some(seconds),
            )),
            Ok(Err(error)) => Err(error.into()),
        }
    }

    fn run_oauth_form(
        &self,
        request: &Request,
    ) -> result::Result<error::Result<Reply>, OAuthErrorCode> {
        let form = OAuthForm::decode(&request.body)?;
        let client = form.required("client_id")?;
        if request.operation == Operation::ExchangeOAuthToken {
            let grant = form.grant()?;
            Ok(self
                .auth
                .oauth_token(client, grant, &request.peer)
                .map(|tokens| Reply::ok(Payload::OAuthToken(tokens.into()))))
        } else {
            let token = form.required("token")?;
            Ok(self
                .auth
                .oauth_revoke_token(client, token, &request.peer)
                .map(|()| Reply::ok(Payload::Empty)))
        }
    }

    fn oauth_logins(&self, request: &Request) -> Result<Reply> {
        let identity = self.authorize_request(request)?;
        let identity = identity.ok_or(ApiError::Unauthenticated)?;
        let user = identity.user().ok_or(ApiError::Unauthenticated)?;
        if request.operation == Operation::RevokeOAuthLogin {
            let login = uuid(&request.params, "loginId", || ApiError::ValidationFailed)?;
            self.auth.oauth_revoke_login(user.id, login)?;
            return Ok(Reply::empty());
        }
        let scope = Scope::OAuthLogins(user.id);
        let (after, limit) = parse_query(&request.query, |value| {
            match cursor::decode(value, &scope)? {
                Key::OAuthLogin(key) => Ok(key),
                _ => Err(platform::error::Error::InvalidInput),
            }
        })?;
        let mut logins = self.auth.oauth_logins(user.id)?;
        if let Some(after) = after {
            logins.retain(|login| OAuthLoginKey::from(login) < after);
        }
        let page = cursor::page(logins, limit, &scope, |login| Key::OAuthLogin(login.into()))?;
        let current = identity.oauth_login();
        Ok(Reply::ok(Payload::OAuthLogins(Page {
            items: page
                .items
                .into_iter()
                .map(|login| OAuthLoginView::new(login, current))
                .collect(),
            next_cursor: page.next_cursor,
        })))
    }
}

/// Render a request refusal for an OAuth form endpoint.
pub(crate) fn invalid_oauth_request() -> Reply {
    form_error(OAuthErrorCode::InvalidRequest, None)
}

fn form_error(error: OAuthErrorCode, retry_after: Option<i64>) -> Reply {
    Reply {
        status: if retry_after.is_some() { 429 } else { 400 },
        ..Reply::ok(Payload::OAuthError(OAuthErrorView { error, retry_after }))
    }
}
