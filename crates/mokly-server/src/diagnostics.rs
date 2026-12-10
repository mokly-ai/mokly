//! Render diagnostics stay separate from public failure response bodies.

use std::io;

use mokly_model::build_state::BuildDiagnostic;

use crate::error::ServerError;

/// CLI-owned typed error reporting boundary.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = DiagnosticsMock))]
pub trait Diagnostics: Send + Sync {
    /// Report a render failure once through the command's reporter.
    fn failed(&self, error: &ServerError);
    /// Report the first resource failure of one accept backoff period.
    fn accept_failed(&self, error: &io::Error);
    /// Report successful acceptance after a backoff period.
    fn accept_recovered(&self);
}

/// Library consumers can route diagnostics through their tracing subscriber.
pub struct TracingDiagnostics;
impl Diagnostics for TracingDiagnostics {
    fn failed(&self, error: &ServerError) {
        tracing::error!(%error, "catalogue render failed");
    }
    fn accept_failed(&self, error: &io::Error) {
        tracing::warn!(%error, "listener cannot accept connections; retrying");
    }
    fn accept_recovered(&self) {
        tracing::info!("listener can accept connections again");
    }
}

/// CLI-owned text of a failed render, which the build state route lists.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = FailureTextMock))]
pub trait FailureText: Send + Sync {
    /// The errors that the command's reporter prints for `error`, in plain mode.
    fn diagnostics(&self, error: &ServerError) -> Vec<BuildDiagnostic>;
}

/// Library consumers without a reporter keep no text for a failed render.
pub struct NoFailureText;
impl FailureText for NoFailureText {
    fn diagnostics(&self, _error: &ServerError) -> Vec<BuildDiagnostic> {
        Vec::new()
    }
}
