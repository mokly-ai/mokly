//! Authenticate member-only session routes before validating their inputs.

use mkc_store_interface::agent_sessions::SessionActor;

use crate::agent_sessions::input::Action;
use crate::dispatch::{ApiDispatcher, Request};
use crate::error::{ApiError, Result};
use crate::payload::Reply;

impl ApiDispatcher {
    pub(crate) fn dispatch_agent_sessions(&self, request: Request) -> Result<Reply> {
        let credential = match request.credential.as_deref() {
            Some(credential) => credential,
            None if request.mutating => return Err(ApiError::Unauthenticated),
            None => return Err(ApiError::NotFound),
        };
        let identity = self.auth.authenticate(credential)?;
        if request.mutating {
            self.auth.csrf(
                &identity,
                request.origin.as_deref(),
                request.csrf.as_deref(),
            )?;
        }
        if let Some(error) = request.body_error {
            return Err(error);
        }
        let (project, action) = Action::parse(
            request.operation,
            &request.params,
            &request.body,
            &request.query,
        )?;
        self.agent_sessions.execute(
            SessionActor {
                id: identity.user.id,
                name: identity.user.name,
            },
            project,
            action,
        )
    }
}
