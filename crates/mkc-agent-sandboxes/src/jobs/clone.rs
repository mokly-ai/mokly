//! The `cloning` step of a create job: the repository access rule, the clone token and the
//! check out.

use mkc_branch_sandbox::outcome::CheckoutOutcome;
use mkc_branch_sandbox::request::CheckoutRequest;
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use sandbox_interface::ProviderRef;

use crate::error::Result;
use crate::records::{self, Guard};
use crate::store::write;

use super::access;
use super::create::BranchContext;
use super::run::{JobRun, Outcome, Step};
use super::token::{self, Minted};

/// What the repository access rule allows.
enum Access {
    /// The clone's installation and repository, as GitHub IDs, and the repository's name.
    Granted {
        installation: i64,
        repository: i64,
        name: String,
    },
    /// The rule refused, and the record ended with this cause.
    Refused(SandboxEndCause),
    /// The record no longer has the job.
    Superseded,
}

/// Clone the branch into the record's sandbox and make the agent branch. A check out that ran
/// renewed the provider timeout, which the job records.
pub(super) async fn run(
    run: &JobRun,
    context: &BranchContext,
    sandbox: &ProviderRef,
) -> Result<Step> {
    let (installation, repository, name) = match check_access(run).await? {
        Access::Granted {
            installation,
            repository,
            name,
        } => (installation, repository, name),
        Access::Refused(cause) => return Ok(Step::Stop(Outcome::Ended(cause))),
        Access::Superseded => return Ok(Step::Stop(Outcome::Superseded)),
    };
    let id = run.record.id;
    let token = match token::mint(run, installation, repository).await? {
        Minted::Token(token) => token,
        Minted::Refused => {
            tracing::warn!(sandbox_id = %id, "GitHub refused the clone token");
            return Ok(Step::Stop(run.end(SandboxEndCause::CloneFailed).await?));
        }
        Minted::Failed => {
            tracing::warn!(sandbox_id = %id, "the clone token was not minted");
            return Ok(Step::Stop(run.retry(SandboxEndCause::StartFailed).await?));
        }
    };
    let request = CheckoutRequest {
        repository: name,
        start_branch: context.start_branch.clone(),
        agent_branch: context.branch.clone(),
        prefer_pushed: run.record.restart,
        token,
    };
    let at = run.parts.runtime.now();
    let checked_out = run.parts.provider.check_out(sandbox.clone(), request).await;
    if checked_out.is_ok() {
        run.renewed(at).await?;
    }
    let outcome = match checked_out {
        Ok(CheckoutOutcome::CheckedOut { .. }) => return Ok(Step::Next(())),
        Ok(CheckoutOutcome::StartBranchMissing) => {
            run.end(SandboxEndCause::StartBranchMissing).await?
        }
        Ok(CheckoutOutcome::Failed { step, exit_code }) => {
            tracing::warn!(sandbox_id = %id, ?step, ?exit_code, "the clone failed");
            run.end(SandboxEndCause::CloneFailed).await?
        }
        Err(error) => run.failure(&error, SandboxEndCause::StartFailed).await?,
    };
    Ok(Step::Stop(outcome))
}

/// Apply the repository access rule in its own transaction. A refusal ends the record with its
/// cause in the same transaction.
async fn check_access(run: &JobRun) -> Result<Access> {
    let (key, job) = (run.key(), run.job.id);
    let (at, destroy) = (run.parts.runtime.now(), run.parts.runtime.id());
    let turns = run.parts.turns.clone();
    write(
        &run.parts.store,
        "apply the repository access rule",
        move |queries| {
            Ok(match access::apply(queries, key.project_id)? {
                Ok(granted) => Access::Granted {
                    installation: granted.installation.github_id,
                    repository: granted.repository.github_id,
                    name: granted.repository.full_name,
                },
                Err(cause) => {
                    match records::end(
                        queries,
                        turns.as_deref(),
                        key,
                        Guard::Job(job),
                        cause,
                        at,
                        destroy,
                    )? {
                        true => Access::Refused(cause),
                        false => Access::Superseded,
                    }
                }
            })
        },
    )
    .await
}
