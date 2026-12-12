//! Authenticate agent login routes before validating their request bodies.

use crate::agent_logins::input::Action;
use crate::agent_logins::service::AgentLoginsApi;
use crate::dispatch::{ApiDispatcher, Request};
use crate::error::{ApiError, Result};
use crate::payload::Reply;

impl ApiDispatcher {
    pub(crate) fn dispatch_agent_logins(
        &self,
        request: Request,
        service: &dyn AgentLoginsApi,
    ) -> Result<Reply> {
        let credential = request
            .credential
            .as_deref()
            .ok_or(ApiError::Unauthenticated)?;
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
        let (workspace, action) = Action::parse(&request)?;
        service.execute(identity.user.id, workspace, action)
    }
}
