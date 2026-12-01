//! Typed publish offset conflicts at the runner's log sink boundary.

use mkc_build_interface::error::Error;
use mkc_build_interface::log::{BuildLogChunk, BuildLogSink, BuildStream};
use mkc_build_interface::outcome::BuildStep;
use mkc_store_interface::build_log::{BuildLogAppend, BuildLogsMock};
use unimock::{MockFn, Unimock, matching};

use crate::tests::build_fixtures::{BUILD, LEASE, OPERATION, clock_runtime, transactions};

use super::{AttemptFailure, AttemptSink};

#[tokio::test]
async fn publish_offset_conflict_returns_the_current_position() {
    let sink = AttemptSink {
        transactions: transactions(Unimock::new(
            BuildLogsMock::append_publish_log
                .some_call(matching!(_, _, _))
                .answers(&|_, id, chunk, offsets| {
                    assert_eq!(id, BUILD);
                    assert_eq!(chunk.attempt_operation_id, OPERATION);
                    assert_eq!(offsets, 3..25);
                    Ok(BuildLogAppend::OffsetMismatch { current_offset: 23 })
                }),
        )),
        runtime: clock_runtime(),
        build: BUILD,
        operation: OPERATION,
        lease: LEASE,
    };
    let result = sink
        .write(BuildLogChunk {
            attempt_operation_id: OPERATION,
            step: BuildStep::Publish,
            stream: BuildStream::Stdout,
            file_offsets: Some(3..25),
            bytes: b"[redacted]".to_vec(),
        })
        .await;
    assert!(
        matches!(
            &result,
            Err(Error::Internal(error)) if matches!(
                error.source_ref().downcast_ref::<AttemptFailure>(),
                Some(AttemptFailure::PublishOffsetMismatch { current_offset: 23 })
            )
        ),
        "expected typed sink conflict, got {result:?}"
    );
}
