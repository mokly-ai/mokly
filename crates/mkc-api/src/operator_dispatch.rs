//! Operator reads: the operator check first, then the input, one log line and the read.

use crate::dispatch::{ApiDispatcher, Request};
use crate::error::Result;
use crate::operator::input::Read;
use crate::payload::{Payload, Reply};

impl ApiDispatcher {
    /// Admit the operator before any input is read, then log and run the one read.
    ///
    /// Every caller who is not an operator gets `not-found`, whatever the input, so the
    /// answer never shows which input would be valid.
    pub(crate) fn dispatch_operator(&self, request: &Request) -> Result<Reply> {
        let operator = self.operator_gate.admit(request.credential.as_deref())?;
        let read = Read::parse(request.operation, &request.params, &request.query)?;
        operator.log_read(request.operation, read.targets());
        let payload = match read {
            Read::Overview => Payload::OperatorOverview(self.operator.overview()?),
            Read::Users(query) => Payload::OperatorUsers(self.operator.users(&query)?),
            Read::User(user) => Payload::OperatorUser(self.operator.user(user)?),
            Read::Workspaces(query) => {
                Payload::OperatorWorkspaces(self.operator.workspaces(&query)?)
            }
            Read::Workspace(workspace) => {
                Payload::OperatorWorkspace(self.operator.workspace(workspace)?)
            }
        };
        Ok(Reply::ok(payload))
    }
}

#[cfg(test)]
#[path = "_tests_/operator_dispatch/mod.rs"]
mod tests;
