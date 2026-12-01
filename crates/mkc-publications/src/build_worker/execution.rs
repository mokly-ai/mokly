//! First runs, resumed publish, and attempt shutdown at the lease boundary.

use std::sync::Arc;

use mkc_build_interface::input::{Branch, ConfigPath, HeadSha, Repository, UploadEndpoint};
use mkc_build_interface::log::BuildLogSink;
use mkc_build_interface::request::{BuildRequest, BuildResumeRequest, Comparison};
use mkc_build_interface::runner::BuildRunResult;
use mkc_build_interface::secret::Secret;
use mkc_github_interface::error::Error as ProviderError;
use mkc_store_interface::build::Build;

use crate::error::{ErrorResultExt, Result};

use super::finalize::AttemptResult;
use super::reason;
use super::service::{BuildShutdown, ClaimedBuild, DatabaseBuildWorker, Execution, FirstRun};
use super::sink::{AttemptSink, lost};

enum Stop {
    Shutdown,
    LeaseLost,
}

enum RunEnd {
    Finished(AttemptResult),
    Detached,
}

impl DatabaseBuildWorker {
    pub(super) async fn run_attempt(
        &self,
        attempt: ClaimedBuild,
        shutdown: BuildShutdown,
    ) -> Result<()> {
        let control = Arc::new(AttemptSink::new(
            self.transactions.clone(),
            self.runtime.clone(),
            &attempt.build,
        )?);
        let mut execution = Box::pin(self.execute_owned(&attempt, control.clone()));
        let stop = tokio::select! {
            biased;
            () = shutdown.wait() => Stop::Shutdown,
            () = self.wait_for_lease_loss(&control) => Stop::LeaseLost,
            result = &mut execution => return match result? {
                RunEnd::Finished(outcome) => self.finalize_attempt(&attempt.build, outcome).await,
                RunEnd::Detached => Ok(()),
            },
        };
        control.stop_writes();
        let detach = match stop {
            Stop::Shutdown => control.at_local_takeover_point(),
            Stop::LeaseLost => tokio::select! {
                detach = control.detach_on_lease_loss() => detach,
                () = shutdown.wait() => control.at_local_takeover_point(),
            },
        };
        if detach {
            control.detach.request();
            let result = execution.await?;
            if matches!(stop, Stop::Shutdown) {
                match result {
                    RunEnd::Detached => {
                        if control.release().await.is_err() {
                            tracing::warn!(build_id = %attempt.build.id, attempt = attempt.build.attempt, "detached build lease could not be released");
                        }
                    }
                    RunEnd::Finished(outcome) => {
                        self.finalize_attempt(&attempt.build, outcome).await?
                    }
                }
            }
        }
        Ok(())
    }

    async fn execute_owned(
        &self,
        attempt: &ClaimedBuild,
        control: Arc<AttemptSink>,
    ) -> Result<RunEnd> {
        let sink: Arc<dyn BuildLogSink> = control.clone();
        let result = match &attempt.execution {
            Execution::Start(first) => {
                return self.start(&attempt.build, first, control, sink).await;
            }
            Execution::Resume => {
                self.runner
                    .resume(resume_request(&attempt.build)?, sink, Some(control))
                    .await
            }
        };
        Ok(run_end(result))
    }

    async fn start(
        &self,
        build: &Build,
        first: &FirstRun,
        control: Arc<AttemptSink>,
        sink: Arc<dyn BuildLogSink>,
    ) -> Result<RunEnd> {
        let credentials = self.credentials.clone();
        let installation = first.installation;
        let repository = first.repository;
        let token = tokio::task::spawn_blocking(move || {
            credentials.repository_read(installation, repository)
        })
        .await
        .context("join repository credential mint")?;
        let result = match token {
            Ok(token) => {
                let request = match self.request(build, first, token.expose()) {
                    Ok(request) => request,
                    Err(error) => {
                        let reason = reason::request(&error);
                        return Ok(RunEnd::Finished(AttemptResult::Infrastructure(reason)));
                    }
                };
                return Ok(run_end(
                    self.runner.run_detachable(request, sink, control).await,
                ));
            }
            Err(ProviderError::Forbidden | ProviderError::NotFound) => {
                AttemptResult::RepositoryUnavailable
            }
            Err(error) => AttemptResult::Infrastructure(reason::mint(&error)),
        };
        Ok(RunEnd::Finished(result))
    }

    fn request(
        &self,
        build: &Build,
        first: &FirstRun,
        installation_token: &str,
    ) -> Result<BuildRequest> {
        Ok(BuildRequest {
            build_id: build.id.0,
            attempt_operation_id: build.attempt_operation_id.ok_or_else(lost)?,
            project_id: build.project_id,
            repository: Repository::new(first.repository_name.clone())
                .context("validate build repository")?,
            head_sha: HeadSha::new(build.head_sha.clone()).context("validate build head")?,
            branch: Branch::new(build.branch.clone()).context("validate build branch")?,
            comparison: match &build.base_ref {
                Some(base) => Comparison::Base {
                    base_ref: Branch::new(base.clone()).context("validate build base")?,
                },
                None => Comparison::CurrentOnly,
            },
            config_path: ConfigPath::new(build.config_path.clone())
                .context("validate build config path")?,
            deadline_at: build.deadline_at.ok_or_else(lost)?,
            upload_endpoint: UploadEndpoint::new(
                &format!(
                    "{}/v1/projects/{}/publications",
                    self.config.api_origin, build.project_id
                ),
                build.project_id,
            )
            .context("build project upload endpoint")?,
            upload_token: first.upload_token.clone(),
            installation_token: Secret::new(installation_token)
                .context("validate repository credential")?,
        })
    }
}

fn resume_request(build: &Build) -> Result<BuildResumeRequest> {
    Ok(BuildResumeRequest {
        build_id: build.id.0,
        attempt_operation_id: build.attempt_operation_id.ok_or_else(lost)?,
        deadline_at: build.deadline_at.ok_or_else(lost)?,
        sandbox_provider_ref: build.sandbox_provider_ref.clone().ok_or_else(lost)?,
        stdout_offset: build.publish_stdout_offset.unwrap_or_default(),
        stderr_offset: build.publish_stderr_offset.unwrap_or_default(),
    })
}

fn run_end(result: BuildRunResult) -> RunEnd {
    match result {
        BuildRunResult::Finished(outcome) => RunEnd::Finished(AttemptResult::Runner(outcome)),
        BuildRunResult::Detached => RunEnd::Detached,
    }
}
