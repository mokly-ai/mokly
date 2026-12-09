//! The operator check of the operator operations and the log line of each operator read.

use std::sync::Arc;

use mkc_auth::error;
use mkc_auth::service::Authenticator;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::operators::OperatorEmails;
use tracing::field;

use crate::error::{ApiError, Result};
use crate::operation::Operation;

/// The operator check that every operator operation makes before it reads its input.
#[unimock::unimock(api = [OperatorAdmitMock])]
pub(crate) trait OperatorAccess: Send + Sync {
    /// Admit the account of this session credential when it is an operator.
    ///
    /// Every other caller gets `not-found`: a request without a credential, an unknown,
    /// revoked or expired session, and an account that is not on the operator list. An
    /// internal failure of the authentication stays an internal error.
    fn admit(&self, credential: Option<&str>) -> Result<Operator>;
}

/// Session authentication, then the environment's operator list.
pub(crate) struct OperatorGate {
    /// Session authentication, which also records the session's activity.
    pub(crate) auth: Arc<dyn Authenticator>,
    /// The environment's operator list.
    pub(crate) operators: OperatorEmails,
}

impl OperatorAccess for OperatorGate {
    fn admit(&self, credential: Option<&str>) -> Result<Operator> {
        let credential = credential.ok_or(ApiError::NotFound)?;
        let identity = match self.auth.authenticate(credential) {
            Err(error::Error::Unauthenticated | error::Error::SessionExpired) => {
                return Err(ApiError::NotFound);
            }
            identity => identity?,
        };
        if !self.operators.contains(&identity.user.email) {
            return Err(ApiError::NotFound);
        }
        Ok(Operator {
            user: identity.user.id,
        })
    }
}

/// An account that the operator check admitted. Only the check creates one.
pub(crate) struct Operator {
    user: UserId,
}

/// The records that one operator read names. A list read names none.
#[derive(Clone, Copy, Default)]
pub(crate) struct OperatorTargets {
    /// The account that the read opens.
    pub(crate) user: Option<UserId>,
    /// The workspace that the read opens.
    pub(crate) workspace: Option<OrganizationId>,
}

impl Operator {
    /// Write the one log line of an operator read.
    ///
    /// The line names the operator by user ID, the operation and the target IDs, and the
    /// log formatter adds the time. It holds no email and no search text.
    pub(crate) fn log_read(&self, operation: Operation, targets: OperatorTargets) {
        tracing::info!(
            operator = %self.user,
            ?operation,
            target_user = targets.user.map(field::display),
            target_workspace = targets.workspace.map(field::display),
            "operator read"
        );
    }
}

#[cfg(test)]
#[path = "_tests_/operator_access_tests.rs"]
mod tests;
