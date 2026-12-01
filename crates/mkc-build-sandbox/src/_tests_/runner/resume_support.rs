//! File-only backend fixtures for resuming the original sandbox.

use std::sync::{Arc, Mutex};

use chrono::TimeDelta;
use mkc_build_interface::log::{BuildLogChunk, BuildLogSink, BuildLogSinkMock};
use mkc_build_interface::request::BuildResumeRequest;
use sandbox_interface::{ProviderRef, SandboxLifecycleMock};
use tokio::sync::Notify;
use unimock::{Clause, MockFn, Unimock, matching};
use uuid::Uuid;

use crate::clock::BuildClockMock;
use crate::runner::SandboxBuildRunner;

use super::fixtures::now;
use super::publish_script::{PublishScript, reads};
use super::support::capabilities;

const PROVIDER: &str = "existing-sandbox-for-resume";

pub(super) fn request(stdout_offset: u64, stderr_offset: u64) -> BuildResumeRequest {
    BuildResumeRequest {
        build_id: Uuid::from_u128(17),
        attempt_operation_id: Uuid::from_u128(19),
        deadline_at: now() + TimeDelta::minutes(5),
        sandbox_provider_ref: PROVIDER.into(),
        stdout_offset,
        stderr_offset,
    }
}

pub(super) fn runner(backend: impl Clause) -> SandboxBuildRunner {
    SandboxBuildRunner::new(
        capabilities(Arc::new(Unimock::new(backend))),
        Arc::new(Unimock::new(
            BuildClockMock::now.each_call(matching!()).returns(now()),
        )),
        "test-builds".into(),
    )
    .unwrap()
}

pub(super) fn files(request: &BuildResumeRequest, script: PublishScript) -> impl Clause {
    files_with_limit(request, script, 64 * 1024 * 1024)
}

pub(super) fn files_with_limit(
    request: &BuildResumeRequest,
    script: PublishScript,
    limit: usize,
) -> impl Clause {
    reads(
        request.attempt_operation_id,
        ProviderRef::new(PROVIDER),
        Arc::new(Mutex::new(Some(script))),
        limit,
    )
}

pub(super) fn destroy(destroyed: Arc<Notify>) -> impl Clause {
    SandboxLifecycleMock::destroy_sandbox
        .next_call(matching!(_))
        .answers_arc(Arc::new(move |_, actual| {
            assert_eq!(actual, ProviderRef::new(PROVIDER));
            destroyed.notify_one();
            Ok(())
        }))
}

pub(super) fn recording_sink() -> (Arc<dyn BuildLogSink>, Arc<Mutex<Vec<BuildLogChunk>>>) {
    let chunks = Arc::new(Mutex::new(Vec::new()));
    let recorded = chunks.clone();
    let sink = Unimock::new(
        BuildLogSinkMock::write
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, chunk| {
                recorded.lock().unwrap().push(chunk);
                Ok(())
            })),
    );
    (Arc::new(sink), chunks)
}
