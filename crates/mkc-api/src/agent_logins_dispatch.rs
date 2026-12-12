//! Authenticate agent login routes before validating their request bodies.

use crate::agent_logins::input::Action;
use crate::agent_logins::service::AgentLoginsApi;
use crate::dispatch::{ApiDispatcher, Request};
use crate::error::{ApiError, Result};
use crate::payload::Reply;

impl ApiDispatcher {
    pub(crate) fn dispatch_agent_logins(
        &self,
        mut request: Request,
        service: &dyn AgentLoginsApi,
    ) -> Result<Reply> {
        let identity = self.authorize_agent(&mut request)?;
        let user = identity.user().ok_or(ApiError::PermissionDenied)?;
        let (workspace, action) = Action::parse(&request)?;
        service.execute(user.id, workspace, action)
    }
}
