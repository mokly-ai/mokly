//! A publish range conflict pauses writes until the caller chooses ownership.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use futures_util::poll;
use mkc_build_interface::error::Error;
use mkc_build_interface::log::{BuildLogSinkMock, BuildStream};
use mkc_build_interface::outcome::BuildOutcome;
use mkc_build_interface::runner::{
    BuildRunControlMock, BuildRunResult, BuildRunner, PublishConflictAction,
};
use tokio::sync::Notify;
use unimock::{MockFn, Unimock, matching};

use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE, OUTPUT_FILES};

use super::publish_script::{PublishScript, content, missing};
use super::resume_support::{destroy, files, request, runner};

#[tokio::test(start_paused = true)]
async fn on_a_range_conflict_the_caller_can_read_on_or_detach() {
    for decision in [PublishConflictAction::ReadOn, PublishConflictAction::Detach] {
        let request = request(0, 9);
        let stderr_written = Arc::new(AtomicBool::new(false));
        let can_exit = stderr_written.clone();
        let script = PublishScript::new(move |file, read| {
            let exited = can_exit.load(Ordering::SeqCst);
            let bytes = match file {
                EXIT_FILE if exited => b"0\n".as_slice(),
                EXIT_FILE => return Err(missing()),
                HEARTBEAT_FILE => b"1\n",
                _ if file == OUTPUT_FILES[0] && exited => b"aa\nbb\ncc\n",
                _ if file == OUTPUT_FILES[0] => b"",
                _ => b"recorded\nlate\n",
            };
            Ok(content(read, bytes))
        });
        let writes = Arc::new(Mutex::new(Vec::new()));
        let record = writes.clone();
        let sink = Unimock::new(BuildLogSinkMock::write.each_call(matching!(_)).answers_arc(
            Arc::new(move |_, chunk| {
                let stream = chunk.stream;
                let range = chunk.file_offsets.clone();
                record
                    .lock()
                    .unwrap()
                    .push((stream, range.clone(), chunk.bytes));
                if stream == BuildStream::Stderr {
                    stderr_written.store(true, Ordering::SeqCst);
                }
                if stream == BuildStream::Stdout && range == Some(0..9) {
                    return Err(Error::PublishOffsetMismatch { current_offset: 3 });
                }
                Ok(())
            }),
        ));
        let control = Unimock::new(
            BuildRunControlMock::publish_offset_conflict
                .next_call(matching!(BuildStream::Stdout, 3))
                .returns(decision),
        );
        let files = files(&request, script);
        let destroyed = Arc::new(Notify::new());
        let runner = match decision {
            PublishConflictAction::ReadOn => runner((files, destroy(destroyed.clone()))),
            PublishConflictAction::Detach => runner(files),
        };
        let result = runner
            .resume(request, Arc::new(sink), Some(Arc::new(control)))
            .await;
        assert_eq!(
            poll!(Box::pin(destroyed.notified()).as_mut()).is_ready(),
            decision == PublishConflictAction::ReadOn,
        );
        let writes = writes.lock().unwrap();
        let received: Vec<_> = writes
            .iter()
            .map(|(stream, range, bytes)| (*stream, range.clone(), bytes.as_slice()))
            .collect();
        let prefix = [
            (BuildStream::Stderr, Some(9..14), b"late\n".as_slice()),
            (BuildStream::Stdout, Some(0..9), b"aa\nbb\ncc\n".as_slice()),
        ];
        let (correct_result, expected) = match decision {
            PublishConflictAction::ReadOn => (
                matches!(result, BuildRunResult::Finished(BuildOutcome::Completed)),
                [
                    prefix.as_slice(),
                    &[
                        (BuildStream::Stdout, Some(3..9), b"bb\ncc\n".as_slice()),
                        (BuildStream::System, None, b"exit 0\n".as_slice()),
                    ],
                ]
                .concat(),
            ),
            PublishConflictAction::Detach => {
                (matches!(result, BuildRunResult::Detached), prefix.to_vec())
            }
        };
        assert!(correct_result, "{decision:?} returned {result:?}");
        assert_eq!(received, expected, "{decision:?}");
    }
}
