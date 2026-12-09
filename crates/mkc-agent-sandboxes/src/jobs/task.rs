//! One claimed job in its own task: its work, its claim and the stop of the job loop.

use std::sync::Arc;

use mkc_store_interface::agent_sandboxes::{BranchSandbox, SandboxJobKind};
use tokio::sync::{OwnedSemaphorePermit, watch};

use crate::error::Result;
use crate::store::write;

use super::run::{JobRun, Outcome};
use super::service::JobParts;
use super::stop::Action;
use super::{create, lease, resume, stop};

/// How the task of a job ended.
enum Ending {
    /// The job loop stops.
    Stopped,
    /// The job lost its claim.
    ClaimLost,
    /// The job's work returned.
    Done(Result<Outcome>),
}

/// Run the job of a claimed record until its work returns, its claim is lost or the job loop
/// stops. The permit holds the job's place in the cap of the process until the task ends.
pub(super) async fn run(
    parts: Arc<JobParts>,
    record: BranchSandbox,
    _permit: OwnedSemaphorePermit,
    mut stopping: watch::Receiver<bool>,
) {
    let Some(job) = record.job else {
        return;
    };
    let run = JobRun { parts, record, job };
    let ending = {
        let work = execute(&run);
        let claim = lease::keep(&run);
        tokio::pin!(work, claim);
        tokio::select! {
            biased;
            _ = stopping.wait_for(|stopping| *stopping) => Ending::Stopped,
            () = &mut claim => Ending::ClaimLost,
            outcome = &mut work => Ending::Done(outcome),
        }
    };
    let (id, kind) = (run.record.id, run.job.kind);
    match ending {
        Ending::Stopped => release(&run).await,
        Ending::ClaimLost => {
            tracing::warn!(sandbox_id = %id, job = ?kind, "a sandbox job stopped: it lost its claim")
        }
        Ending::Done(outcome) => report(&run, outcome),
    }
}

async fn execute(run: &JobRun) -> Result<Outcome> {
    match run.job.kind {
        SandboxJobKind::Create => create::run(run).await,
        SandboxJobKind::Resume => resume::run(run).await,
        SandboxJobKind::Pause => stop::run(run, Action::Pause).await,
        SandboxJobKind::Destroy => stop::run(run, Action::Destroy).await,
    }
}

/// Give the claim back, so that another replica takes the job at once.
async fn release(run: &JobRun) {
    let (id, job) = (run.record.id, run.job.id);
    let released = write(
        &run.parts.store,
        "release a sandbox job claim",
        move |queries| queries.release_agent_sandbox_job(id, job),
    )
    .await;
    if let Err(error) = released {
        tracing::warn!(sandbox_id = %id, ?error, "a sandbox job claim was not released");
    }
}

fn report(run: &JobRun, outcome: Result<Outcome>) {
    let (id, kind, attempt) = (run.record.id, run.job.kind, run.job.attempts);
    match outcome {
        Ok(Outcome::Finished) => {
            tracing::info!(sandbox_id = %id, job = ?kind, "a sandbox job finished")
        }
        Ok(Outcome::Ended(cause)) => {
            tracing::warn!(sandbox_id = %id, job = ?kind, ?cause, "a sandbox record ended")
        }
        Ok(Outcome::Retry) => tracing::warn!(
            sandbox_id = %id,
            job = ?kind,
            attempt,
            "a sandbox job failed; the next claim tries again"
        ),
        Ok(Outcome::Superseded) => tracing::info!(
            sandbox_id = %id,
            job = ?kind,
            "a sandbox job stopped: the record has another job"
        ),
        Ok(Outcome::GaveUp) => {
            tracing::warn!(sandbox_id = %id, job = ?kind, attempt, "a sandbox job gave up")
        }
        Err(error) => {
            tracing::error!(sandbox_id = %id, job = ?kind, ?error, "a sandbox job failed")
        }
    }
}
