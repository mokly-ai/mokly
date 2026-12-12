//! The create of a record's sandbox, its recovery after an ambiguous answer, and the find.

use sandbox_interface::{
    BackendCreateSandboxRequest, BackendSandbox, Error as SandboxError, OperationId, ProviderRef,
    ResourceOwner, SandboxConsumer, SandboxId, SandboxLifecycleMock, SandboxLifetime,
    SandboxNetworkPolicy, SandboxStartRefusal, SandboxStartRetry, SandboxState,
    TemporaryStartRefusalReason,
};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::provider::BranchSandboxProvider;

use super::support::{DEPLOYMENT, provider, record, unavailable, variant};

/// Provider text that no error of the crate may carry.
const PROVIDER_TEXT: &str = "provider says ghs_leakedToken";

/// The create of the record: its IDs, the project as the platform owner, the
/// idle auto-pause lifetime, the `branch` profile, an open network policy, no
/// snapshot and no size.
fn expected() -> BackendCreateSandboxRequest {
    BackendCreateSandboxRequest {
        sandbox_id: SandboxId::from_uuid(Uuid::from_u128(1)),
        operation_id: OperationId::from_uuid(Uuid::from_u128(2)),
        owner: ResourceOwner::platform(Uuid::from_u128(3)),
        consumer: SandboxConsumer::Runtime,
        lifetime: SandboxLifetime::IdleAutoPause,
        size: None,
        deployment_id: DEPLOYMENT.into(),
        profile: "branch".into(),
        network: SandboxNetworkPolicy::Open,
        snapshot_provider_ref: None,
    }
}

fn found(reference: &str) -> BackendSandbox {
    BackendSandbox {
        provider_ref: ProviderRef::new(reference),
        state: SandboxState::Ready,
    }
}

#[tokio::test]
async fn a_create_searches_first_and_makes_one_sandbox_when_none_exists() {
    let backend = Unimock::new((
        SandboxLifecycleMock::recover_sandbox_create
            .next_call(matching!((request) if *request == expected()))
            .returns(Ok(None)),
        SandboxLifecycleMock::create_sandbox
            .next_call(matching!((request) if *request == expected()))
            .returns(Ok(found("created"))),
    ));
    let created = provider(backend).create(record()).await.unwrap();
    assert_eq!(created.as_str(), "created");
}

#[tokio::test]
async fn a_create_adopts_the_sandbox_that_an_earlier_attempt_made() {
    let backend = Unimock::new(
        SandboxLifecycleMock::recover_sandbox_create
            .next_call(matching!((request) if *request == expected()))
            .returns(Ok(Some(found("earlier")))),
    );
    let adopted = provider(backend).create(record()).await.unwrap();
    assert_eq!(adopted.as_str(), "earlier");
}

#[tokio::test]
async fn an_ambiguous_create_searches_again_and_never_creates_twice() {
    let cases = [
        ("found", Ok(Some(found("created"))), Ok("created")),
        ("missing", Ok(None), Err("unavailable")),
        ("search unavailable", Err(unavailable()), Err("unavailable")),
    ];
    for (name, second_search, expected_result) in cases {
        let backend = Unimock::new((
            SandboxLifecycleMock::recover_sandbox_create
                .next_call(matching!((request) if *request == expected()))
                .returns(Ok(None)),
            SandboxLifecycleMock::create_sandbox
                .next_call(matching!((request) if *request == expected()))
                .returns(Err(unavailable())),
            SandboxLifecycleMock::recover_sandbox_create
                .next_call(matching!((request) if *request == expected()))
                .returns(second_search),
        ));
        let result = provider(backend).create(record()).await;
        let result = result.as_ref().map(ProviderRef::as_str).map_err(variant);
        assert_eq!(result, expected_result, "{name}");
    }
}

#[tokio::test]
async fn a_failed_search_creates_nothing() {
    let cases = [
        ("unavailable", unavailable(), "unavailable"),
        (
            "failure",
            SandboxError::internal_message(PROVIDER_TEXT),
            "internal",
        ),
    ];
    for (name, failure, expected_variant) in cases {
        let backend = Unimock::new(
            SandboxLifecycleMock::recover_sandbox_create
                .next_call(matching!(_))
                .returns(Err(failure)),
        );
        let result = provider(backend).create(record()).await;
        let found = result.as_ref().map(ProviderRef::as_str).map_err(variant);
        assert_eq!(found, Err(expected_variant), "{name}");
        let error = result.unwrap_err();
        assert!(!format!("{error:?}").contains(PROVIDER_TEXT), "{name}");
    }
}

#[tokio::test]
async fn a_refused_or_failed_create_is_typed_and_carries_no_provider_text() {
    let refusal = SandboxError::SandboxStartRefused {
        backend_id: "e2b".into(),
        refusal: SandboxStartRefusal::Temporary {
            reason: TemporaryStartRefusalReason::OutOfCapacity,
            retry: SandboxStartRetry::default(),
        },
    };
    let cases = [
        ("temporary refusal", refusal, "unavailable"),
        (
            "failure",
            SandboxError::internal_message(PROVIDER_TEXT),
            "internal",
        ),
    ];
    for (name, failure, expected_variant) in cases {
        let backend = Unimock::new((
            SandboxLifecycleMock::recover_sandbox_create
                .next_call(matching!(_))
                .returns(Ok(None)),
            SandboxLifecycleMock::create_sandbox
                .next_call(matching!(_))
                .returns(Err(failure)),
        ));
        let result = provider(backend).create(record()).await;
        let created = result.as_ref().map(ProviderRef::as_str).map_err(variant);
        assert_eq!(created, Err(expected_variant), "{name}");
        let error = result.unwrap_err();
        assert!(!format!("{error:?}").contains(PROVIDER_TEXT), "{name}");
        assert!(!error.to_string().contains(PROVIDER_TEXT), "{name}");
    }
}

#[tokio::test]
async fn find_searches_with_the_create_request_and_never_creates() {
    let cases = [
        ("found", Ok(Some(found("earlier"))), Ok(Some("earlier"))),
        ("missing", Ok(None), Ok(None)),
        ("unavailable", Err(unavailable()), Err("unavailable")),
    ];
    for (name, answer, expected_result) in cases {
        let backend = Unimock::new(
            SandboxLifecycleMock::recover_sandbox_create
                .next_call(matching!((request) if *request == expected()))
                .returns(answer),
        );
        let result = provider(backend).find(record()).await;
        let result = result
            .as_ref()
            .map(|found| found.as_ref().map(ProviderRef::as_str))
            .map_err(variant);
        assert_eq!(result, expected_result, "{name}");
    }
}
