//! Credential, CSRF and scope checks shared by the dispatcher paths.

use mkc_auth::service::Identity;
use mkc_domain::client_origins::ClientOrigin;

use crate::dispatch::{ApiDispatcher, Request};
use crate::error::{ApiError, Result};

impl ApiDispatcher {
    pub(crate) fn authorize_request(
        &self,
        request: &Request,
    ) -> Result<(Option<Identity>, ClientOrigin)> {
        let identity = match request.credential.as_deref() {
            Some(credential) => Some(self.auth.authenticate(credential)?),
            None if request.operation.anonymous_read() => None,
            None => return Err(ApiError::Unauthenticated),
        };
        let client = if request.mutating {
            self.auth.csrf(
                identity.as_ref().ok_or(ApiError::Unauthenticated)?,
                request.origin.as_deref(),
                request.csrf.as_deref(),
            )?
        } else {
            ClientOrigin::App
        };
        if let Some(identity) = &identity {
            request.operation.require_scope(identity.scopes)?;
        }
        Ok((identity, client))
    }
}
