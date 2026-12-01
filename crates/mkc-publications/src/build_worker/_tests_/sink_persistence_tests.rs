//! Typed publish offset conflicts at the runner's log sink boundary.

use mkc_build_interface::error::Error;
use mkc_build_interface::log::{BuildLogChunk, BuildLogSink, BuildStream};
use mkc_build_interface::outcome::BuildStep;
use mkc_store_interface::build_log::{BuildLogAppend, BuildLogsMock};
use mkc_store_interface::build_state::BuildState;
use unimock::{MockFn, Unimock, matching};

use crate::error::Result;
use crate::tests::build_fixtures::{BUILD, OPERATION, build, clock_runtime, transactions};

use super::AttemptSink;

#[tokio::test]
async fn publish_offset_conflict_returns_the_current_position() -> Result<()> {
    let sink = AttemptSink::new(
        transactions(Unimock::new(
            BuildLogsMock::append_publish_log
                .some_call(matching!(_, _, _))
                .answers(&|_, id, chunk, offsets| {
                    assert_eq!(id, BUILD);
                    assert_eq!(chunk.attempt_operation_id, OPERATION);
                    assert_eq!(offsets, 3..25);
                    Ok(BuildLogAppend::OffsetMismatch { current_offset: 23 })
                }),
        )),
        clock_runtime(),
        &build(BuildState::Running),
        false,
    )?;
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
            Err(Error::PublishOffsetMismatch { current_offset: 23 })
        ),
        "expected typed sink conflict, got {result:?}"
    );
    Ok(())
}
