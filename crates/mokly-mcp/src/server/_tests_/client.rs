//! A client of the server on an in-memory pipe.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::Arc;
use std::time::Duration;

use serde_json::Value;
use tokio::io::{
    AsyncBufReadExt, AsyncWriteExt, BufReader, DuplexStream, Lines, ReadHalf, WriteHalf, duplex,
    split,
};
use tokio::task::JoinHandle;
use tokio::time::timeout;
use unimock::Unimock;

use super::{McpServer, ServerError, StdioServer};

/// The `initialize` request of a client of protocol version 2025-06-18.
pub(super) const INITIALIZE: &str = r#"{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}"#;

/// The polling deadline of one answer.
const ANSWER_WAIT: Duration = Duration::from_secs(10);

/// The client end of a running server.
pub(super) struct Client {
    writer: WriteHalf<DuplexStream>,
    answers: Lines<BufReader<ReadHalf<DuplexStream>>>,
    server: JoinHandle<Result<(), ServerError>>,
}

impl Client {
    /// Start a server of version 1.2.3 with these tools.
    pub(super) fn start(tools: Unimock) -> Self {
        let (client, server) = duplex(1 << 22);
        let (server_reads, mut server_writes) = split(server);
        let stdio = StdioServer::new(Arc::new(tools), "1.2.3");
        let server = tokio::spawn(async move {
            let mut input = BufReader::new(server_reads);
            stdio.serve(&mut input, &mut server_writes).await
        });
        let (client_reads, writer) = split(client);
        Self {
            writer,
            answers: BufReader::new(client_reads).lines(),
            server,
        }
    }

    /// Start a server, and initialize it.
    pub(super) async fn initialized(tools: Unimock) -> Self {
        let mut client = Self::start(tools);
        client.send(INITIALIZE).await;
        assert_eq!(client.answer().await["id"], 0);
        client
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

    /// End the input. Give each answer that came after the last read, and the
    /// result of the server.
    pub(super) async fn finish(mut self) -> (Vec<Value>, Result<(), ServerError>) {
        self.writer.shutdown().await.unwrap();
        let mut rest = Vec::new();
        while let Some(line) = self.answers.next_line().await.unwrap() {
            rest.push(serde_json::from_str(&line).unwrap());
        }
        (rest, self.server.await.unwrap())
    }
}
