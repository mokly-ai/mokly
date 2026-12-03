//! Live publish redraws preserve carriage returns and raw file ranges.

use std::time::Duration;

use mkc_build_interface::log::BuildStream;
use mkc_build_interface::outcome::{BuildOutcome, BuildStep};
use tokio::time::Instant;

use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, OUTPUT_FILES};

use super::fixtures::request;
use super::publish_script::{PublishScript, content, missing};
use super::script::complete;
use super::support::Harness;

#[tokio::test(start_paused = true)]
async fn publish_delivers_a_redraw_while_holding_a_split_credential() {
    let exit_at = Instant::now() + Duration::from_secs(3);
    let script = PublishScript::new(move |file, read| {
        let exited = Instant::now() >= exit_at;
        let bytes = match file {
            EXIT_FILE if !exited => return Err(missing()),
            EXIT_FILE => b"0\n".as_slice(),
            HEARTBEAT_FILE => b"1\n",
            _ if file == OUTPUT_FILES[0] && exited => {
                b"Rendering catalogue\rghs_demo.Token-123\rDone\n"
            }
            _ if file == OUTPUT_FILES[0] => b"Rendering catalogue\rghs_demo",
            _ => b"",
        };
        Ok(content(read, bytes))
    });
    let mut calls = complete();
    let publish = calls.pop().unwrap().supervised_by(script);
    calls.push(publish);
    let harness = Harness::new(request(), calls);
    assert!(matches!(harness.run().await, BuildOutcome::Completed));
    let chunks = harness.chunks.lock().unwrap();
    let redraws: Vec<_> = chunks
        .iter()
        .filter(|chunk| chunk.step == BuildStep::Publish && chunk.stream == BuildStream::Stdout)
        .map(|chunk| (chunk.file_offsets.clone(), chunk.bytes.as_slice()))
        .collect();
    assert_eq!(
        redraws,
        [
            (Some(0..20), b"Rendering catalogue\r".as_slice()),
            (Some(20..44), b"[redacted]\rDone\n".as_slice()),
        ]
    );
}
