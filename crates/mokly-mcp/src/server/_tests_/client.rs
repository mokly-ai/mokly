//! A client of the server on an in-memory pipe.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::pending;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::Value;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader, DuplexStream, Lines, duplex};
use tokio::sync::oneshot;
use tokio::task::JoinHandle;
use tokio::time::timeout;
use unimock::Unimock;

use super::{McpServer, ServerError, StdioServer};

/// The `initialize` request of a client of protocol version 2025-06-18.
pub(super) const INITIALIZE: &str = r#"{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}"#;

/// The size of an in-memory pipe that no test fills.
const WIDE: usize = 1 << 22;

/// The size of an output pipe that no answer fits in.
const NARROW: usize = 8;

/// The polling deadline of one answer.
const ANSWER_WAIT: Duration = Duration::from_secs(10);

/// The events of one test, in their order. The client writes "server
/// returned" right after `serve` returns, so a test can show what happened
/// before that.
pub(super) type Log = Arc<Mutex<Vec<&'static str>>>;

/// The client end of a running server.
pub(super) struct Client {
    writer: DuplexStream,
    answers: Lines<BufReader<DuplexStream>>,
    server: JoinHandle<Result<(), ServerError>>,
    stop: Option<oneshot::Sender<()>>,
}

impl Client {
    /// Start a server of version 1.2.3 with these tools.
    pub(super) fn start(tools: Unimock) -> Self {
        Self::logged(tools, Log::default())
    }

    /// Start a server of version 1.2.3 with these tools, and write its return
    /// in `log`.
    pub(super) fn logged(tools: Unimock, log: Log) -> Self {
        Self::connected(tools, log, WIDE)
    }

    fn connected(tools: Unimock, log: Log, output: usize) -> Self {
        let (writer, server_reads) = duplex(WIDE);
        let (mut server_writes, client_reads) = duplex(output);
        let (stop, stopped) = oneshot::channel();
        let stdio = StdioServer::new(Arc::new(tools), "1.2.3");
        let server = tokio::spawn(async move {
            let mut input = BufReader::new(server_reads);
            // Only a sent stop completes the future, not a dropped sender.
            let stop = Box::pin(async move {
                if stopped.await.is_err() {
                    pending::<()>().await;
                }
            });
            let served = stdio.serve(&mut input, &mut server_writes, stop).await;
            log.lock().unwrap().push("server returned");
            served
        });
        Self {
            writer,
            answers: BufReader::new(client_reads).lines(),
            server,
            stop: Some(stop),
        }
    }

    /// Start a server, and initialize it.
    pub(super) async fn initialized(tools: Unimock) -> Self {
        Self::initialized_logged(tools, Log::default()).await
    }

    /// Start a server that writes its return in `log`, and initialize it.
    pub(super) async fn initialized_logged(tools: Unimock, log: Log) -> Self {
        Self::logged(tools, log).initialize().await
    }

    /// Start a server that writes its return in `log`, and initialize it. Its
    /// output holds only the first bytes of an answer, so the write of each
    /// answer waits until the client reads it.
    pub(super) async fn initialized_narrow(tools: Unimock, log: Log) -> Self {
        Self::connected(tools, log, NARROW).initialize().await
    }

    async fn initialize(mut self) -> Self {
        self.send(INITIALIZE).await;
        assert_eq!(self.answer().await["id"], 0);
        self
    }

    /// Write one line.
    pub(super) async fn send(&mut self, line: &str) {
        self.writer.write_all(line.as_bytes()).await.unwrap();
        self.writer.write_all(b"\n").await.unwrap();
    }

    /// Read the next answer. A missing answer fails the test after a polling
    /// deadline of 10 seconds.
    pub(super) async fn answer(&mut self) -> Value {
        let Ok(line) = timeout(ANSWER_WAIT, self.answers.next_line()).await else {
            panic!("the server gave no answer in {ANSWER_WAIT:?}");
        };
        let line = line
            .unwrap()
            .unwrap_or_else(|| panic!("the server ended without an answer"));
        serde_json::from_str(&line).unwrap()
    }

    /// Read the first bytes of the next answer. Behind a narrow output, the
    /// write of that answer then waits for the next read. A missing answer
    /// fails the test after a polling deadline of 10 seconds.
    pub(super) async fn answer_begins(&mut self) {
        let Ok(bytes) = timeout(ANSWER_WAIT, self.answers.get_mut().fill_buf()).await else {
            panic!("the server began no answer in {ANSWER_WAIT:?}");
        };
        assert_ne!(bytes.unwrap(), b"");
    }

    /// End the input, and read nothing.
    pub(super) async fn end_input(&mut self) {
        self.writer.shutdown().await.unwrap();
    }

    /// Close the output, and give the result of the server.
    pub(super) async fn close_output(self) -> Result<(), ServerError> {
        drop(self.answers);
        self.server.await.unwrap()
    }

    /// Send the stop, and do not wait for the server.
    pub(super) fn send_stop(&mut self) {
        if let Some(stop) = self.stop.take() {
            stop.send(()).unwrap();
        }
    }

    /// Send the stop, and keep the input open. Give the result of the server,
    /// which must return within a polling deadline of 10 seconds.
    pub(super) async fn stop(mut self) -> Result<(), ServerError> {
        self.send_stop();
        let Ok(served) = timeout(ANSWER_WAIT, &mut self.server).await else {
            panic!("the server did not stop in {ANSWER_WAIT:?}");
        };
        served.unwrap()
    }

    /// End the input. Give each answer that came after the last read, and the
    /// result of the server.
    pub(super) async fn finish(mut self) -> (Vec<Value>, Result<(), ServerError>) {
        self.end_input().await;
        let mut rest = Vec::new();
        while let Some(line) = self.answers.next_line().await.unwrap() {
            rest.push(serde_json::from_str(&line).unwrap());
        }
        (rest, self.server.await.unwrap())
    }
}
