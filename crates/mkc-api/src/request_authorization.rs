//! Credential, CSRF and scope checks shared by dispatcher and upload paths.

use mkc_auth::api_keys::KeyUse;
use mkc_auth::error::Error;
use mkc_auth::identity::Identity;
use mkc_auth::service::Authenticator;
use mkc_domain::client_origins::ClientOrigin;

use crate::dispatch::{ApiDispatcher, Request};
use crate::error::{ApiError, Result};
use crate::operation::Operation;
use crate::payload::{Payload, Reply};
use crate::upload_error::UploadError;

pub(crate) fn authorize_api_key(
    auth: &dyn Authenticator,
    operation: Operation,
    bearer: &str,
    usage: KeyUse,
) -> Result<Identity> {
    let identity = match auth.authenticate_key(bearer, usage) {
        Ok(identity) => identity,
        Err(Error::Unauthenticated) if usage == KeyUse::Upload => {
            return Err(ApiError::Upload(UploadError::Unauthorized));
        }
        Err(error) => return Err(error.into()),
    };
    if operation.requires_github_session() {
        return Err(ApiError::PermissionDenied);
    }
    operation.require_scope(identity.scopes)?;
    Ok(identity)
}

impl ApiDispatcher {
    pub(crate) fn read_session(&self, identity: Option<&Identity>) -> Result<Reply> {
        let identity = identity.ok_or(ApiError::Unauthenticated)?;
        let payload = match identity.session() {
            Some(session) => Payload::Session(self.platform.session(session)?),
            None => Payload::BearerSession(
                self.platform
                    .bearer_session(identity.user().ok_or(ApiError::Unauthenticated)?)?,
            ),
        };
        Ok(Reply::ok(payload))
    }

    pub(crate) fn authorize_request(
        &self,
        request: &Request,
    ) -> Result<(Option<Identity>, ClientOrigin)> {
        if let Some(bearer) = &request.bearer {
            if request.credential.is_some()
                || matches!(
                    request.operation,
                    Operation::RotateSession | Operation::SignOut
                )
            {
                return Err(ApiError::ValidationFailed);
            }
            if !request.operation.checks_bearer_scope() {
                return Err(ApiError::Unauthenticated);
            }
            let identity = authorize_api_key(
                self.auth.as_ref(),
                request.operation,
                bearer,
                KeyUse::Request,
            )?;
            if !request.operation.accepts_api_key() {
                return Err(ApiError::Unauthenticated);
            }
            return Ok((Some(identity), ClientOrigin::App));
        }
        let session = match request.credential.as_deref() {
            Some(credential) => Some(self.auth.authenticate(credential)?),
            None if request.operation.anonymous_read() => None,
            None => return Err(ApiError::Unauthenticated),
        };
        let client = if request.mutating {
            self.auth.csrf(
                session.as_ref().ok_or(ApiError::Unauthenticated)?,
                request.origin.as_deref(),
                request.csrf.as_deref(),
            )?
        } else {
            ClientOrigin::App
        };
        if let Some(session) = &session {
            request.operation.require_scope(session.scopes)?;
        }
        Ok((session.map(Into::into), client))
    }
}
