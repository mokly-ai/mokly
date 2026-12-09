//! Create, create recovery, resume, pause, inspection, destruction and inventory.

use std::time::Duration;

use sandbox_interface::{
    BackendCreateSandboxRequest, Error as SandboxError, OperationId, ProviderRef, ResourceKind,
    ResourceOwner, SandboxConsumer, SandboxId, SandboxLifecycle, SandboxLifetime,
    SandboxNetworkPolicy, SandboxResumableLifecycle, SandboxStartRefusal, SandboxState,
};
use tokio::time::timeout;

use crate::error::{Error, Result};
use crate::failure::Failure;
use crate::outcome::{InventoryEntry, ProviderState, ResumeOutcome};
use crate::request::SandboxRecord;

/// The time limit of one provider lifecycle or file call.
pub(crate) const CALL_LIMIT: Duration = Duration::from_secs(120);

/// The logical profile that the backend maps to the branch template.
const PROFILE: &str = "branch";

/// The create of a record's sandbox, which recovery repeats exactly.
///
/// No size: the template sets the sandbox size. An open network policy: the
/// backend's `branch` profile adds its deny list.
pub(crate) fn create_request(
    record: SandboxRecord,
    deployment_id: &str,
) -> BackendCreateSandboxRequest {
    BackendCreateSandboxRequest {
        sandbox_id: SandboxId::from_uuid(record.id),
        operation_id: OperationId::from_uuid(record.create_operation_id),
        owner: ResourceOwner::platform(record.project_id),
        consumer: SandboxConsumer::Runtime,
        lifetime: SandboxLifetime::IdleAutoPause,
        size: None,
        deployment_id: deployment_id.to_owned(),
        profile: PROFILE.into(),
        network: SandboxNetworkPolicy::Open,
        snapshot_provider_ref: None,
    }
}

pub(crate) async fn create(
    lifecycle: &dyn SandboxLifecycle,
    request: BackendCreateSandboxRequest,
) -> Result<ProviderRef> {
    if let Some(found) = recover(lifecycle, request.clone()).await? {
        return Ok(found);
    }
    match timeout(CALL_LIMIT, lifecycle.create_sandbox(request.clone())).await {
        Ok(Ok(sandbox)) => Ok(sandbox.provider_ref),
        Ok(Err(SandboxError::BackendUnavailable { .. })) | Err(_) => {
            recover(lifecycle, request).await?.ok_or(Error::Unavailable)
        }
        Ok(Err(SandboxError::SandboxStartRefused {
            refusal: SandboxStartRefusal::Temporary { .. },
            ..
        })) => Err(Error::Unavailable),
        Ok(Err(_)) => Err(Error::internal(Failure::Create)),
    }
}

/// Find the sandbox of a create without dispatching a create.
pub(crate) async fn recover(
    lifecycle: &dyn SandboxLifecycle,
    request: BackendCreateSandboxRequest,
) -> Result<Option<ProviderRef>> {
    match timeout(CALL_LIMIT, lifecycle.recover_sandbox_create(request)).await {
        Ok(Ok(found)) => Ok(found.map(|sandbox| sandbox.provider_ref)),
        Ok(Err(error)) => Err(fault(&error, Failure::Recovery)),
        Err(_) => Err(Error::Unavailable),
    }
}

pub(crate) async fn resume(
    resumable: &dyn SandboxResumableLifecycle,
    sandbox: ProviderRef,
) -> Result<ResumeOutcome> {
    match timeout(CALL_LIMIT, resumable.resume_sandbox(sandbox)).await {
        Ok(Ok(resumed)) => match state(resumed.state) {
            ProviderState::Running => Ok(ResumeOutcome::Running),
            ProviderState::Gone => Ok(ResumeOutcome::Gone),
            ProviderState::Paused => Err(Error::internal(Failure::ResumedPaused)),
        },
        Ok(Err(error)) if gone(&error) => Ok(ResumeOutcome::Gone),
        Ok(Err(error)) => Err(fault(&error, Failure::Resume)),
        Err(_) => Err(Error::Unavailable),
    }
}

pub(crate) async fn pause(
    resumable: &dyn SandboxResumableLifecycle,
    sandbox: ProviderRef,
) -> Result<()> {
    match timeout(CALL_LIMIT, resumable.pause_sandbox(sandbox)).await {
        Ok(Ok(_)) => Ok(()),
        Ok(Err(error)) if gone(&error) => Ok(()),
        Ok(Err(error)) => Err(fault(&error, Failure::Pause)),
        Err(_) => Err(Error::Unavailable),
    }
}

pub(crate) async fn inspect(
    lifecycle: &dyn SandboxLifecycle,
    sandbox: ProviderRef,
) -> Result<ProviderState> {
    match timeout(CALL_LIMIT, lifecycle.inspect_sandbox(sandbox)).await {
        Ok(Ok(found)) => Ok(state(found.state)),
        Ok(Err(error)) if gone(&error) => Ok(ProviderState::Gone),
        Ok(Err(error)) => Err(fault(&error, Failure::Inspect)),
        Err(_) => Err(Error::Unavailable),
    }
}

pub(crate) async fn destroy(lifecycle: &dyn SandboxLifecycle, sandbox: ProviderRef) -> Result<()> {
    match timeout(CALL_LIMIT, lifecycle.destroy_sandbox(sandbox)).await {
        Ok(Ok(())) => Ok(()),
        Ok(Err(error)) if gone(&error) => Ok(()),
        Ok(Err(error)) => Err(fault(&error, Failure::Destroy)),
        Err(_) => Err(Error::Unavailable),
    }
}

pub(crate) async fn inventory(
    lifecycle: &dyn SandboxLifecycle,
    deployment_id: &str,
) -> Result<Vec<InventoryEntry>> {
    match timeout(
        CALL_LIMIT,
        lifecycle.list_managed_sandboxes(deployment_id.to_owned()),
    )
    .await
    {
        Ok(Ok(sandboxes)) => Ok(sandboxes
            .into_iter()
            .map(|sandbox| InventoryEntry {
                record_id: sandbox.sandbox_id.map(SandboxId::as_uuid),
                create_operation_id: sandbox.operation_id.map(OperationId::as_uuid),
                provider_ref: sandbox.provider_ref,
                state: state(sandbox.state),
            })
            .collect()),
        Ok(Err(error)) => Err(fault(&error, Failure::Inventory)),
        Err(_) => Err(Error::Unavailable),
    }
}

/// Whether a provider error says that the provider no longer has the sandbox.
pub(crate) fn gone(error: &SandboxError) -> bool {
    matches!(
        error,
        SandboxError::NotFound {
            resource: ResourceKind::Sandbox
        } | SandboxError::SandboxStateConflict {
            state: SandboxState::Destroying | SandboxState::Destroyed | SandboxState::Failed
        }
    )
}

fn state(state: SandboxState) -> ProviderState {
    match state {
        SandboxState::Creating | SandboxState::Ready => ProviderState::Running,
        SandboxState::Paused => ProviderState::Paused,
        SandboxState::Destroying | SandboxState::Destroyed | SandboxState::Failed => {
            ProviderState::Gone
        }
    }
}

/// An unavailable provider can answer later; any other error is a fixed internal fact.
#[track_caller]
fn fault(error: &SandboxError, failure: Failure) -> Error {
    if matches!(error, SandboxError::BackendUnavailable { .. }) {
        Error::Unavailable
    } else {
        Error::internal(failure)
    }
}
