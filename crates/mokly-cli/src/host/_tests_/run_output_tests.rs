//! Check that a blocked protocol stream cannot hold the host run open.

use std::io::{self, Write};
use std::pin::pin;
use std::sync::mpsc::{Receiver, channel};
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::thread;
use std::time::Duration;

use futures_util::poll;
use tokio::sync::{mpsc, oneshot};

use crate::connect::serve::launch::ServeEvent;
use crate::connect::stop::Stop;
use crate::host::protocol_capture::Capture;
use crate::host::run::HostRun;
use crate::host::stdout::queued_stdout;
use crate::version::VERSION;

use super::run_fixture::{Fixture, prepared, start_request};

#[tokio::test(start_paused = true)]
async fn host_ends_while_stdout_writer_is_blocked() {
    let output = Capture::default();
    let (entered, writing) = oneshot::channel();
    let (release, released) = channel();
    let (dropped, written) = oneshot::channel();
    let writer = BlockedWriter {
        entered: Some(entered),
        released,
        dropped: Some(dropped),
        output: output.clone(),
    };
    let (writer, drain) = queued_stdout(writer).unwrap();
    let (fixture, mut starts) = Fixture::new(&output);
    let (send, input) = mpsc::channel(1);
    let stop = Stop::default();
    let services = fixture.services();
    let prepared = prepared();
    let mut run = pin!(services.run(&prepared, input, Box::new(writer), &stop));

    assert_eq!(poll!(&mut run), Poll::Pending);
    let mut child = starts.try_recv().unwrap();
    writing.await.unwrap();
    child.event(ServeEvent::Ready("127.0.0.1:43127".parse().unwrap()));
    start_request(&send);
    assert_eq!(poll!(&mut run), Poll::Pending);

    drop(send);
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert!(child.goodbye_at_stop.try_recv().unwrap().is_empty());
    child.release.send(()).unwrap();
    assert_eq!(poll!(&mut run), Poll::Ready(0));
    assert_eq!(child.dropped.try_recv(), Ok(()));
    assert!(!drain.finish(Duration::ZERO));
    assert!(output.take().is_empty());

    release.send(()).unwrap();
    written.await.unwrap();
    assert_eq!(
        output.take(),
        [
            format!("{{\"type\":\"hello\",\"hostVersion\":1,\"version\":\"{VERSION}\"}}\n"),
            "{\"type\":\"branch\",\"branch\":\"main\"}\n".into(),
            "{\"type\":\"serve\",\"state\":\"ready\",\"url\":\"http://127.0.0.1:43127\"}\n".into(),
            "{\"type\":\"answer\",\"id\":\"a\",\"result\":null,\"error\":null}\n".into(),
            "{\"type\":\"goodbye\"}\n".into(),
        ],
    );
}

#[tokio::test(start_paused = true)]
async fn host_answer_budget_shuts_down_while_stdout_is_blocked() {
    let output = Capture::default();
    let (entered, writing) = oneshot::channel();
    let (release, released) = channel();
    let (dropped, written) = oneshot::channel();
    let (writer, drain) = queued_stdout(BlockedWriter {
        entered: Some(entered),
        released,
        dropped: Some(dropped),
        output: output.clone(),
    })
    .unwrap();
    let stderr = Arc::new(Mutex::new(Vec::new()));
    let (fixture, mut starts) = Fixture::with_stderr(&output, Some(stderr.clone()));
    let (send, input) = mpsc::channel(1);
    let stop = Stop::default();
    let services = fixture.services();
    let prepared = prepared();
    let mut run = pin!(services.run(&prepared, input, Box::new(writer), &stop));
    assert_eq!(poll!(&mut run), Poll::Pending);
    let mut child = starts.try_recv().unwrap();
    writing.await.unwrap();

    let request = format!(
        "{{\"type\":\"start-serve\",\"id\":\"{}\"}}",
        "a".repeat(1_000_000)
    );
    for _ in 0..16 {
        send.try_send(request.as_bytes().to_vec()).unwrap();
        assert_eq!(poll!(&mut run), Poll::Pending);
    }
    assert!(!stop.requested.is_cancelled());
    assert!(stderr.lock().unwrap().is_empty());
    send.try_send(request.into_bytes()).unwrap();
    assert_eq!(poll!(&mut run), Poll::Pending);
    assert!(
        stop.requested.is_cancelled(),
        "answer budget must request shutdown"
    );
    assert!(child.goodbye_at_stop.try_recv().unwrap().is_empty());
    child.release.send(()).unwrap();
    assert_eq!(poll!(&mut run), Poll::Ready(0));
    assert_eq!(child.dropped.try_recv(), Ok(()));
    assert!(!drain.finish(Duration::ZERO));

    release.send(()).unwrap();
    written.await.unwrap();
    let lines = output.take();
    assert_eq!(
        lines
            .iter()
            .filter(|line| line.starts_with("{\"type\":\"answer\""))
            .count(),
        17,
    );
    assert_eq!(
        lines.last().map(String::as_str),
        Some("{\"type\":\"goodbye\"}\n")
    );
    assert_eq!(
        stderr.lock().unwrap().as_slice(),
        [
            "! The host command stops, because standard output was not read and the waiting answers passed 16 MiB.\n"
        ],
    );
}

struct BlockedWriter {
    entered: Option<oneshot::Sender<()>>,
    released: Receiver<()>,
    dropped: Option<oneshot::Sender<()>>,
    output: Capture,
}

impl Write for BlockedWriter {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        assert_eq!(thread::current().name(), Some("mokly-host-stdout"));
        if let Some(entered) = self.entered.take() {
            entered.send(()).unwrap();
            if self.released.recv().is_err() {
                return Err(io::ErrorKind::BrokenPipe.into());
            }
        }
        self.output.write(bytes)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.output.flush()
    }
}

impl Drop for BlockedWriter {
    fn drop(&mut self) {
        if let Some(dropped) = self.dropped.take() {
            let _ = dropped.send(());
        }
    }
}
