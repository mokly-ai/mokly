//! The create job: the provider sandbox, then each setup step from the record's step.

use mkc_branch_sandbox::error::Error;
use mkc_branch_sandbox::outcome::{InstallOutcome, ResumeOutcome};
use mkc_branch_sandbox::request::{ConnectRequest, InstallRequest};
use mkc_store_interface::agent_sandboxes::{BranchSandboxSetup, SandboxEndCause};
use sandbox_interface::ProviderRef;

use crate::codes::CodeRequest;
use crate::error::{ErrorResultExt, Result};
use crate::store::read;
use crate::timing::INSTALL_LIMIT;

use super::clone;
use super::run::{JobRun, Outcome, Step};

/// Every failure of a create job ends the record with this cause.
const FAILED: SandboxEndCause = SandboxEndCause::StartFailed;

/// The branch and the project facts of the setup steps.
pub(super) struct BranchContext {
    /// The name of the agent branch.
    pub(super) branch: String,
    /// The branch that a first start clones.
    pub(super) start_branch: String,
    /// The project's configuration path, relative to the repository root.
    pub(super) config_path: String,
}

/// Run the create job of a record from its setup step, and finish it once the record's link is
/// online.
pub(super) async fn run(run: &JobRun) -> Result<Outcome> {
    if run.spent() {
        return run.end(FAILED).await;
    }
    let Some(context) = read_context(run).await? else {
        return Ok(Outcome::Superseded);
    };
    let sandbox = match provider_sandbox(run).await? {
        Step::Next(sandbox) => sandbox,
        Step::Stop(outcome) => return Ok(outcome),
    };
    let mut setup = run.record.setup;
    loop {
        let (step, next) = match setup {
            BranchSandboxSetup::Cloning => (
                clone::run(run, &context, &sandbox).await?,
                BranchSandboxSetup::StartingScreens,
            ),
            BranchSandboxSetup::StartingScreens => (
                connect(run, &context, &sandbox).await?,
                BranchSandboxSetup::Installing,
            ),
            BranchSandboxSetup::Installing => (
                install(run, &context, &sandbox).await?,
                BranchSandboxSetup::Done,
            ),
            BranchSandboxSetup::Done => return run.wait_for_link(FAILED).await,
        };
        if let Step::Stop(outcome) = step {
            return Ok(outcome);
        }
        if !run.set_setup(next).await? {
            return Ok(Outcome::Superseded);
        }
        setup = next;
    }
}

/// Read the branch and the project of the record. None when they are gone with the record.
async fn read_context(run: &JobRun) -> Result<Option<BranchContext>> {
    let (project, branch) = (run.record.project_id, run.record.agent_branch_id);
    read(
        &run.parts.store,
        "read the branch of a sandbox record",
        move |queries| {
            let Some(project) = queries.project(project)? else {
                return Ok(None);
            };
            Ok(queries
                .agent_branch(project.id, branch)?
                .map(|branch| BranchContext {
                    branch: branch.name,
                    start_branch: branch.start_branch,
                    config_path: project.config_path,
                }))
        },
    )
    .await
}

/// The record's provider sandbox, running. Without a stored reference, the provider finds the
/// sandbox of the record's create operation or creates it, and the job stores the reference.
/// The resume starts a sandbox that an earlier attempt left paused, and renews its timeout, which
/// the job records.
async fn provider_sandbox(run: &JobRun) -> Result<Step<ProviderRef>> {
    let provider = &run.parts.provider;
    let sandbox = match &run.record.provider_ref {
        Some(reference) => ProviderRef::new(reference.clone()),
        None => match provider.create(run.sandbox()).await {
            Ok(reference) => {
                if !run.set_provider_ref(&reference).await? {
                    return Ok(Step::Stop(Outcome::Superseded));
                }
                reference
            }
            Err(error) => return Ok(Step::Stop(run.failure(&error, FAILED).await?)),
        },
    };
    let at = run.parts.runtime.now();
    Ok(match provider.resume(sandbox.clone()).await {
        Ok(ResumeOutcome::Running) => {
            run.renewed(at).await?;
            Step::Next(sandbox)
        }
        Ok(ResumeOutcome::Gone) => Step::Stop(run.end(FAILED).await?),
        Err(error) => Step::Stop(run.failure(&error, FAILED).await?),
    })
}

/// Issue a connect code for the record and start `mokly connect` with it.
async fn connect(run: &JobRun, context: &BranchContext, sandbox: &ProviderRef) -> Result<Step> {
    let request = CodeRequest {
        sandbox_id: run.record.id,
        project_id: run.record.project_id,
        branch: context.branch.clone(),
    };
    let codes = run.parts.codes.clone();
    let issued = tokio::task::spawn_blocking(move || codes.issue(&request))
        .await
        .context("join the issue of a connect code")?;
    let Ok(code) = issued else {
        tracing::warn!(sandbox_id = %run.record.id, "a connect code was not issued");
        return Ok(Step::Stop(run.retry(FAILED).await?));
    };
    let request = ConnectRequest {
        record_id: run.record.id,
        config_path: context.config_path.clone(),
        endpoint: format!("{}/v1/connect/exchange", run.parts.api_origin),
        code,
    };
    let at = run.parts.runtime.now();
    Ok(
        match run
            .parts
            .provider
            .start_connect(sandbox.clone(), request)
            .await
        {
            Ok(()) => {
                run.renewed(at).await?;
                Step::Next(())
            }
            Err(error) => Step::Stop(run.failure(&error, FAILED).await?),
        },
    )
}

/// Install the dependencies. Only a gone sandbox stops the start: every other result logs a
/// warning, because serve runs from the bundled CLI and Claude can install again. An install that
/// ran renewed the provider timeout, which the job records.
async fn install(run: &JobRun, context: &BranchContext, sandbox: &ProviderRef) -> Result<Step> {
    let request = InstallRequest {
        config_path: context.config_path.clone(),
        time_limit: INSTALL_LIMIT,
    };
    let (id, at) = (run.record.id, run.parts.runtime.now());
    let installed = run.parts.provider.install(sandbox.clone(), request).await;
    if installed.is_ok() {
        run.renewed(at).await?;
    }
    match installed {
        Ok(InstallOutcome::Installed | InstallOutcome::NothingToInstall) => {}
        Ok(InstallOutcome::Failed { exit_code }) => {
            tracing::warn!(sandbox_id = %id, ?exit_code, "the dependency install failed")
        }
        Ok(InstallOutcome::TimedOut) => {
            tracing::warn!(sandbox_id = %id, "the dependency install passed its time limit")
        }
        Err(Error::Gone) => return Ok(Step::Stop(run.end(FAILED).await?)),
        Err(error) => {
            tracing::warn!(sandbox_id = %id, %error, "the dependency install did not run")
        }
    }
    Ok(Step::Next(()))
}
