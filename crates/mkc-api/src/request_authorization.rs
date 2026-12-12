//! Credential, CSRF and scope checks shared by dispatcher and upload paths.

use mkc_auth::api_keys::KeyUse;
use mkc_auth::error::Error;
use mkc_auth::identity::{CredentialKind, Identity};
use mkc_auth::oauth_access::ACCESS_TOKEN_PREFIX;
use mkc_auth::service::Authenticator;

use crate::dispatch::{ApiDispatcher, Request};
use crate::error::{ApiError, Result};
use crate::operation::Operation;
use crate::payload::{Payload, Reply};
use crate::upload_error::UploadError;

/// Refuse mixed credential types or a malformed bearer on a bearer route.
pub(crate) fn check_credential_headers(request: &Request) -> Result<()> {
    match &request.authorization {
        Ok(None) => Ok(()),
        Ok(Some(_)) | Err(_) if request.credential.is_some() => Err(ApiError::ValidationFailed),
        Err(_) if request.operation.checks_bearer_scope() => Err(ApiError::Unauthenticated),
        _ => Ok(()),
    }
}

pub(crate) fn authorize_bearer(
    auth: &dyn Authenticator,
    operation: Operation,
    bearer: &str,
    usage: KeyUse,
) -> Result<Identity> {
    let oauth = bearer.starts_with(ACCESS_TOKEN_PREFIX);
    let resolved = if oauth {
        auth.authenticate_oauth(bearer)
    } else {
        auth.authenticate_key(bearer, usage)
    };
    let identity = match resolved {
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
    if operation.writes_workspace()
        && matches!(
            &identity.credential_kind,
            CredentialKind::PersonalApiKey(_, Some(_))
        )
    {
        return Err(ApiError::PermissionDenied);
    }
    let accepted = if oauth {
        operation.accepts_oauth_access()
    } else {
        operation.accepts_api_key()
    };
    accepted
        .then_some(identity)
        .ok_or(ApiError::Unauthenticated)
}

impl ApiDispatcher {
    /// Check an agent credential and report any deferred body failure.
    pub(crate) fn authorize_agent(&self, request: &mut Request) -> Result<Identity> {
        if request.operation.agent_sessions()
            && !request.mutating
            && request.credential.is_none()
            && request.bearer().is_none()
        {
            return Err(ApiError::NotFound);
        }
        let identity = self
            .authorize_request(request)?
            .ok_or(ApiError::Unauthenticated)?;
        if let Some(error) = request.body_error.take() {
            return Err(error);
        }
        Ok(identity)
    }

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

    pub(crate) fn authorize_request(&self, request: &Request) -> Result<Option<Identity>> {
        if let Some(bearer) = request.bearer() {
            if matches!(
                request.operation,
                Operation::RotateSession | Operation::SignOut
            ) {
                return Err(ApiError::ValidationFailed);
            }
            if !request.operation.checks_bearer_scope() {
                return Err(ApiError::Unauthenticated);
            }
            let identity = authorize_bearer(
                self.auth.as_ref(),
                request.operation,
                bearer,
                KeyUse::Request,
            )?;
            return Ok(Some(identity));
        }
        let session = match request.credential.as_deref() {
            Some(credential) => Some(self.auth.authenticate(credential)?),
            None if request.operation.anonymous_read() => None,
            None => return Err(ApiError::Unauthenticated),
        };
        if request.mutating {
            self.auth.csrf(
                session.as_ref().ok_or(ApiError::Unauthenticated)?,
                request.origin.as_deref(),
                request.csrf.as_deref(),
            )?;
        }
        if let Some(session) = &session {
            request.operation.require_scope(session.scopes)?;
        }
        Ok(session.map(Into::into))
    }
}
