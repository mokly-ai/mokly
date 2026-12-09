//! The resume job of a paused record whose setup is done.

use mkc_branch_sandbox::outcome::ResumeOutcome;
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use sandbox_interface::ProviderRef;

use crate::error::Result;

use super::run::{JobRun, Outcome};

/// Every failure of a resume job ends the record with this cause.
const FAILED: SandboxEndCause = SandboxEndCause::Lost;

/// Resume the record's provider sandbox, record the renewal of its timeout, and finish once the
/// record's link is online.
pub(super) async fn run(run: &JobRun) -> Result<Outcome> {
    if run.spent() {
        return run.end(FAILED).await;
    }
    let provider = &run.parts.provider;
    let sandbox = match &run.record.provider_ref {
        Some(reference) => ProviderRef::new(reference.clone()),
        None => match provider.find(run.sandbox()).await {
            Ok(Some(reference)) => {
                if !run.set_provider_ref(&reference).await? {
                    return Ok(Outcome::Superseded);
                }
                reference
            }
            Ok(None) => return run.end(FAILED).await,
            Err(error) => return run.failure(&error, FAILED).await,
        },
    };
    let at = run.parts.runtime.now();
    match provider.resume(sandbox).await {
        Ok(ResumeOutcome::Running) => {
            run.renewed(at).await?;
            run.wait_for_link(FAILED).await
        }
        Ok(ResumeOutcome::Gone) => run.end(FAILED).await,
        Err(error) => run.failure(&error, FAILED).await,
    }
}
