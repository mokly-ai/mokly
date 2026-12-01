//! Sandbox creation, credential setup and preparation for the first publish run.

use std::sync::Arc;
use std::time::Duration;

use mkc_build_interface::log::BuildLogSink;
use mkc_build_interface::outcome::{BuildBudget, BuildOutcome, BuildStep};
use mkc_build_interface::request::BuildRequest;
use mkc_build_interface::runner::{BuildRunControl, BuildRunResult};
use sandbox_interface::{
    BackendCreateSandboxRequest, BackendWriteFileRequest, Error as SandboxError, OperationId,
    ProviderRef, ResourceOwner, SandboxConsumer, SandboxId, SandboxLifetime, SandboxNetworkPolicy,
};
use tokio::runtime::Handle;
use tokio::time::{Instant, timeout, timeout_at};

use crate::checkout::CheckoutRunner;
use crate::cleanup::Cleanup;
use crate::command::Command;
use crate::failure::Failure;
use crate::install::DependencyInstaller;
use crate::process::{ProcessDriver, ProcessExecutor, remaining};
use crate::process_log::tokens;
use crate::publish::Publisher;
use crate::publish_poll::{PublishPoll, deadline};
use crate::publish_run::{PublishLaunch, PublishRun};
use crate::runner::SandboxBuildRunner;
use crate::session::{BuildSession, Session};
use crate::supervisor::Supervisor;
use crate::swap::SwapFile;

impl SandboxBuildRunner {
    pub(crate) async fn start(
        &self,
        request: BuildRequest,
        sink: Arc<dyn BuildLogSink>,
        control: &dyn BuildRunControl,
    ) -> BuildRunResult {
        let Ok(runtime) = Handle::try_current() else {
            return BuildRunResult::Finished(Failure::Runtime.outcome());
        };
        let budget = remaining(request.deadline_at, self.clock.now());
        if budget.is_zero() {
            return BuildRunResult::Finished(BuildOutcome::TimedOut {
                step: BuildStep::Checkout,
                budget: BuildBudget::Deadline,
            });
        }
        let seconds = budget.as_secs() + u64::from(budget.subsec_nanos() > 0);
        let create = BackendCreateSandboxRequest {
            sandbox_id: SandboxId::from_uuid(request.build_id),
            operation_id: OperationId::from_uuid(request.attempt_operation_id),
            owner: ResourceOwner::platform(request.project_id.0),
            consumer: SandboxConsumer::Runtime,
            lifetime: SandboxLifetime::OneShot {
                max_lifetime: Duration::from_secs((seconds + 120).min(3600)),
            },
            deployment_id: self.deployment_id.clone(),
            profile: "build".into(),
            network: SandboxNetworkPolicy::Open,
            snapshot_provider_ref: None,
            size: None,
        };
        let mut cleanup = Cleanup::new(self.sandbox.lifecycle.clone(), runtime, create.clone());
        let sandbox = match timeout(
            budget,
            self.sandbox.lifecycle.create_sandbox(create.clone()),
        )
        .await
        {
            Ok(Ok(sandbox)) => sandbox,
            Ok(Err(SandboxError::BackendUnavailable { .. })) | Err(_) => {
                match timeout(
                    remaining(request.deadline_at, self.clock.now()),
                    self.sandbox.lifecycle.recover_sandbox_create(create),
                )
                .await
                {
                    Ok(Ok(Some(sandbox))) => sandbox,
                    _ => {
                        cleanup.resolved();
                        return BuildRunResult::Finished(Failure::Recovery.outcome());
                    }
                }
            }
            Ok(Err(_)) => {
                cleanup.resolved();
                return BuildRunResult::Finished(Failure::Create.outcome());
            }
        };
        cleanup.acquired(sandbox.provider_ref.clone());
        let result = match self.prepare(&request, &sandbox.provider_ref, &sink).await {
            Ok(command) => {
                let budget = remaining(request.deadline_at, self.clock.now());
                if command.contains_credential(&request) {
                    BuildRunResult::Finished(Failure::CredentialInArgument.outcome())
                } else if budget.is_zero() {
                    BuildRunResult::Finished(deadline())
                } else {
                    PublishRun {
                        poll: PublishPoll {
                            supervisor: Supervisor {
                                operation: request.attempt_operation_id,
                                provider: &sandbox.provider_ref,
                                files: self.sandbox.files.as_ref(),
                            },
                            output_limit: self.output_limit,
                        },
                        sink,
                        control: Some(control),
                        cutoff: Instant::now() + budget,
                        tokens: tokens(&request),
                    }
                    .run(
                        Some(PublishLaunch {
                            request: &request,
                            command,
                            processes: self.sandbox.processes.as_ref(),
                        }),
                        [0; 2],
                        &mut cleanup,
                    )
                    .await
                }
            }
            Err(outcome) => BuildRunResult::Finished(outcome),
        };
        cleanup
            .finish(request.build_id, request.attempt_operation_id)
            .await;
        result
    }

    async fn prepare(
        &self,
        request: &BuildRequest,
        provider: &ProviderRef,
        sink: &Arc<dyn BuildLogSink>,
    ) -> Result<Command, BuildOutcome> {
        let cutoff = Instant::now() + remaining(request.deadline_at, self.clock.now());
        if !matches!(
            timeout_at(
                cutoff,
                self.sandbox.files.write_file(BackendWriteFileRequest {
                    sandbox_provider_ref: provider.clone(),
                    root: "/home/user".into(),
                    path: ".mokly-git-credentials".into(),
                    bytes: format!(
                        "https://x-access-token:{}@github.com\n",
                        request.installation_token.expose()
                    )
                    .into_bytes(),
                })
            )
            .await,
            Ok(Ok(()))
        ) {
            return Err(Failure::Write.outcome());
        }
        if !matches!(
            timeout_at(
                cutoff,
                sink.sandbox_acquired(request.attempt_operation_id, provider.as_str())
            )
            .await,
            Ok(Ok(()))
        ) {
            return Err(Failure::Sink.outcome());
        }
        let process: &dyn ProcessDriver = &ProcessExecutor {
            request,
            processes: self.sandbox.processes.clone(),
            clock: self.clock.clone(),
            sink: sink.clone(),
            provider: provider.clone(),
            output_limit: self.output_limit,
        };
        let session: &dyn BuildSession = &Session {
            request,
            sink: sink.clone(),
            clock: self.clock.clone(),
            checkout: &CheckoutRunner { request, process },
            swap: &SwapFile { request, process },
            install: &DependencyInstaller { request, process },
            publish: &Publisher { request, process },
        };
        session.prepare().await
    }
}
