//! Compose a gate with the boundaries that an application test supplies.

use std::sync::Arc;

use unimock::Unimock;

use super::Gate;

impl Gate {
    /// Use test doubles for executor selection, dispatch, and reporting.
    pub(crate) fn with_mocks(
        selector: Arc<Unimock>,
        remote_runner: Arc<Unimock>,
        environment: Arc<Unimock>,
        reporter: Arc<Unimock>,
        interrupt: Arc<Unimock>,
    ) -> Self {
        Self {
            selector,
            remote_runner,
            environment,
            reporter,
            interrupt,
        }
    }
}
