//! The pause and destroy jobs.
//!
//! A pause or destroy job gives up after its attempts and clears itself. The provider's own
//! timeout and the reconciler then pause or destroy the sandbox.

use mkc_branch_sandbox::error::Error;
use sandbox_interface::ProviderRef;

use crate::error::Result;

use super::run::{JobRun, Outcome};

/// What the job does to the provider sandbox.
#[derive(Clone, Copy, Debug)]
pub(super) enum Action {
    /// Pause the sandbox of a paused record.
    Pause,
    /// Destroy the sandbox of an ended record.
    Destroy,
}

/// Pause or destroy the record's provider sandbox, by its reference, or by the record's
/// correlation when the record has none. A sandbox that is gone counts as done.
pub(super) async fn run(run: &JobRun, action: Action) -> Result<Outcome> {
    if run.spent() {
        return run.give_up().await;
    }
    let provider = &run.parts.provider;
    let sandbox = match &run.record.provider_ref {
        Some(reference) => Some(ProviderRef::new(reference.clone())),
        None => match provider.find(run.sandbox()).await {
            Ok(found) => found,
            Err(error) => return failed(run, &error).await,
        },
    };
    if let Some(sandbox) = sandbox {
        let done = match action {
            Action::Pause => provider.pause(sandbox).await,
            Action::Destroy => provider.destroy(sandbox).await,
        };
        match done {
            Ok(()) | Err(Error::Gone) => {}
            Err(error) => return failed(run, &error).await,
        }
    }
    run.finish().await
}

async fn failed(run: &JobRun, error: &Error) -> Result<Outcome> {
    tracing::warn!(
        sandbox_id = %run.record.id,
        job = ?run.job.kind,
        attempt = run.job.attempts,
        %error,
        "a sandbox provider step failed"
    );
    if run.last_attempt() {
        return run.give_up().await;
    }
    Ok(Outcome::Retry)
}
