//! Resume, pause, inspection, destruction and the inventory, from provider answers.

use sandbox_interface::{
    BackendManagedSandbox, Error as SandboxError, OperationId, ProviderRef, SandboxConsumer,
    SandboxId, SandboxLifecycleMock, SandboxLifetime, SandboxResumableLifecycleMock, SandboxState,
};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::outcome::{InventoryEntry, ProviderState, ResumeOutcome};
use crate::provider::BranchSandboxProvider;

use super::support::{
    DEPLOYMENT, PROVIDER, gone, provider, provider_ref, sandbox, unavailable, variant,
};

#[tokio::test]
async fn resume_reports_a_running_or_a_gone_sandbox() {
    let cases = [
        (
            "ready",
            Ok(sandbox(SandboxState::Ready)),
            Ok(ResumeOutcome::Running),
        ),
        ("not found", Err(gone()), Ok(ResumeOutcome::Gone)),
        (
            "destroyed",
            Ok(sandbox(SandboxState::Destroyed)),
            Ok(ResumeOutcome::Gone),
        ),
        (
            "failed",
            Ok(sandbox(SandboxState::Failed)),
            Ok(ResumeOutcome::Gone),
        ),
        ("unavailable", Err(unavailable()), Err("unavailable")),
    ];
    for (name, answer, expected) in cases {
        let backend = Unimock::new(
            SandboxResumableLifecycleMock::resume_sandbox
                .next_call(matching!((sandbox) if sandbox.as_str() == PROVIDER))
                .returns(answer),
        );
        let result = provider(backend).resume(provider_ref()).await;
        assert_eq!(result.map_err(|error| variant(&error)), expected, "{name}");
    }
}

#[tokio::test]
async fn pause_counts_a_gone_sandbox_as_paused() {
    let cases = [
        ("paused", Ok(sandbox(SandboxState::Paused)), Ok(())),
        ("not found", Err(gone()), Ok(())),
        ("unavailable", Err(unavailable()), Err("unavailable")),
        (
            "failure",
            Err(SandboxError::internal_message("e2b")),
            Err("internal"),
        ),
    ];
    for (name, answer, expected) in cases {
        let backend = Unimock::new(
            SandboxResumableLifecycleMock::pause_sandbox
                .next_call(matching!((sandbox) if sandbox.as_str() == PROVIDER))
                .returns(answer),
        );
        let result = provider(backend).pause(provider_ref()).await;
        assert_eq!(result.map_err(|error| variant(&error)), expected, "{name}");
    }
}

#[tokio::test]
async fn inspect_maps_the_provider_state() {
    let cases = [
        (
            "ready",
            Ok(sandbox(SandboxState::Ready)),
            Ok(ProviderState::Running),
        ),
        (
            "creating",
            Ok(sandbox(SandboxState::Creating)),
            Ok(ProviderState::Running),
        ),
        (
            "paused",
            Ok(sandbox(SandboxState::Paused)),
            Ok(ProviderState::Paused),
        ),
        (
            "destroying",
            Ok(sandbox(SandboxState::Destroying)),
            Ok(ProviderState::Gone),
        ),
        ("not found", Err(gone()), Ok(ProviderState::Gone)),
        ("unavailable", Err(unavailable()), Err("unavailable")),
    ];
    for (name, answer, expected) in cases {
        let backend = Unimock::new(
            SandboxLifecycleMock::inspect_sandbox
                .next_call(matching!((sandbox) if sandbox.as_str() == PROVIDER))
                .returns(answer),
        );
        let result = provider(backend).inspect(provider_ref()).await;
        assert_eq!(result.map_err(|error| variant(&error)), expected, "{name}");
    }
}

#[tokio::test]
async fn destroy_counts_a_gone_sandbox_as_destroyed() {
    let cases = [
        ("destroyed", Ok(()), Ok(())),
        ("not found", Err(gone()), Ok(())),
        ("unavailable", Err(unavailable()), Err("unavailable")),
    ];
    for (name, answer, expected) in cases {
        let backend = Unimock::new(
            SandboxLifecycleMock::destroy_sandbox
                .next_call(matching!((sandbox) if sandbox.as_str() == PROVIDER))
                .returns(answer),
        );
        let result = provider(backend).destroy(provider_ref()).await;
        assert_eq!(result.map_err(|error| variant(&error)), expected, "{name}");
    }
}

#[tokio::test]
async fn the_inventory_lists_the_branch_deployment_with_its_correlation() {
    let listed = vec![
        BackendManagedSandbox {
            provider_ref: ProviderRef::new("owned"),
            state: SandboxState::Paused,
            sandbox_id: Some(SandboxId::from_uuid(Uuid::from_u128(1))),
            operation_id: Some(OperationId::from_uuid(Uuid::from_u128(2))),
            consumer: Some(SandboxConsumer::Runtime),
            lifetime: Some(SandboxLifetime::IdleAutoPause),
        },
        BackendManagedSandbox {
            provider_ref: ProviderRef::new("stray"),
            state: SandboxState::Ready,
            sandbox_id: None,
            operation_id: None,
            consumer: None,
            lifetime: None,
        },
    ];
    let backend = Unimock::new(
        SandboxLifecycleMock::list_managed_sandboxes
            .next_call(matching!((deployment) if deployment.as_str() == DEPLOYMENT))
            .returns(Ok(listed)),
    );
    let inventory = provider(backend).inventory().await.unwrap();
    let expected = [
        InventoryEntry {
            record_id: Some(Uuid::from_u128(1)),
            create_operation_id: Some(Uuid::from_u128(2)),
            provider_ref: ProviderRef::new("owned"),
            state: ProviderState::Paused,
        },
        InventoryEntry {
            record_id: None,
            create_operation_id: None,
            provider_ref: ProviderRef::new("stray"),
            state: ProviderState::Running,
        },
    ];
    assert_eq!(inventory, expected);
    let backend = Unimock::new(
        SandboxLifecycleMock::list_managed_sandboxes
            .next_call(matching!(_))
            .returns(Err(unavailable())),
    );
    let result = provider(backend).inventory().await;
    assert_eq!(result.map_err(|error| variant(&error)), Err("unavailable"));
}
