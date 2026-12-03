//! A terminal file read that hangs or stops advancing uses the progress budget.

use std::future::pending;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use chrono::TimeDelta;
use mkc_build_interface::log::BuildStream;
use mkc_build_interface::outcome::BuildOutcome;
use mkc_build_interface::runner::{BuildRunResult, BuildRunner};
use sandbox_interface::{
    BackendFileContent, BackendReadFileRequest, BackendWriteFileRequest, Result, SandboxFiles,
};
use tokio::time::timeout;

use crate::failure::Failure;
use crate::supervisor::{EXIT_FILE, OUTPUT_FILES};

use super::fixtures::now;
use super::publish_script::{content, missing};
use super::resume_support::{recording_sink, request, runner};

struct StallingFiles {
    scan: bool,
}

#[async_trait]
impl SandboxFiles for StallingFiles {
    async fn read_file(&self, read: BackendReadFileRequest) -> Result<BackendFileContent> {
        let (_, file) = read.path.split_once('/').unwrap();
        if file == EXIT_FILE {
            return Ok(content(&read, b"17\n"));
        }
        if file == OUTPUT_FILES[0] {
            if self.scan {
                return Ok(content(&read, b"kept\n"));
            }
            if read.offset > 0 {
                return pending().await;
            }
            let mut chunk = content(&read, b"kept\nmkb_abcd");
            chunk.total_size += 60;
            return Ok(chunk);
        }
        assert_eq!(file, OUTPUT_FILES[1]);
        if self.scan && read.offset == 0 {
            return Err(missing());
        }
        Ok(content(&read, if self.scan { b"earlier" } else { b"" }))
    }

    async fn write_file(&self, _: BackendWriteFileRequest) -> Result<()> {
        panic!("resume must only read files");
    }
}

#[tokio::test(start_paused = true)]
async fn hanging_final_drain_reports_infrastructure_and_keeps_safe_output() {
    let mut request = request(0, 0);
    request.deadline_at = now() + TimeDelta::seconds(2);
    let mut runner = runner(());
    runner.sandbox.files = Arc::new(StallingFiles { scan: false });
    let (sink, chunks) = recording_sink();
    assert_stalled(
        timeout(Duration::from_secs(61), runner.resume(request, sink, None))
            .await
            .unwrap(),
    );
    let output = chunks.lock().unwrap();
    assert_eq!(output.len(), 1);
    assert_eq!(
        (
            output[0].stream,
            output[0].file_offsets.clone(),
            output[0].bytes.as_slice()
        ),
        (BuildStream::Stdout, Some(0..5), b"kept\n".as_slice())
    );
}

#[tokio::test(start_paused = true)]
async fn final_stderr_scan_reports_infrastructure_when_reads_stop_progressing() {
    let request = request(0, 7);
    let mut runner = runner(());
    runner.sandbox.files = Arc::new(StallingFiles { scan: true });
    let (sink, chunks) = recording_sink();
    assert_stalled(
        timeout(Duration::from_secs(61), runner.resume(request, sink, None))
            .await
            .unwrap(),
    );
    let output = chunks.lock().unwrap();
    assert_eq!(output.len(), 1);
    assert_eq!(
        (output[0].stream, output[0].bytes.as_slice()),
        (BuildStream::Stdout, b"kept\n".as_slice())
    );
}

fn assert_stalled(result: BuildRunResult) {
    let BuildRunResult::Finished(BuildOutcome::Infrastructure(error)) = result else {
        panic!("expected stalled supervisor reads, got {result:?}");
    };
    assert!(matches!(
        error.source_ref().downcast_ref::<Failure>(),
        Some(Failure::SupervisorReadStalled)
    ));
}
