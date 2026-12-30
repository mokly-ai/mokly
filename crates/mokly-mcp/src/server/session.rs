//! The MCP stdio session: requests in, answers out, and the tool calls that
//! run at the same time.

use std::collections::HashMap;
use std::io;
use std::pin::pin;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use thiserror::Error;
use tokio::io::{AsyncBufRead, AsyncWrite, AsyncWriteExt};
use tokio::sync::mpsc::{self, UnboundedReceiver};
use tokio::task::{self, AbortHandle, JoinError, JoinSet};
use tokio::time::timeout;

use crate::BoxFuture;
use crate::tools::{ToolOutput, Tools};

use super::answers::{Answer, ProtocolError};
use super::id::RequestId;
use super::lines::{Line, Lines};
use super::protocol::{self, Message, Method};

/// The longest wait after a stop for a client that still reads its answers.
const STOP_WAIT: Duration = Duration::from_secs(1);

/// Serves the MCP tools on a pair of streams.
#[async_trait]
pub trait McpServer: Send + Sync {
    /// Read the requests and write the answers until the input ends or
    /// `stop` completes, such as at a signal. Then stop each running call and
    /// write the answers that are ready. After a `stop`, that write has a
    /// limit of one second, so a client that does not read its answers cannot
    /// hold the server.
    async fn serve(
        &self,
        input: &mut (dyn AsyncBufRead + Send + Unpin),
        output: &mut (dyn AsyncWrite + Send + Unpin),
        stop: BoxFuture<'_, ()>,
    ) -> Result<(), ServerError>;
}

/// Why the server stopped before its input ended.
#[derive(Debug, Error)]
pub enum ServerError {
    /// Standard input failed.
    #[error("[mokly-mcp/server] standard input failed: {source}")]
    Input {
        /// The read error.
        source: io::Error,
    },
    /// Standard output failed.
    #[error("[mokly-mcp/server] standard output failed: {source}")]
    Output {
        /// The write error.
        source: io::Error,
    },
    /// An answer could not be encoded.
    #[error("[mokly-mcp/server] an answer could not be encoded: {source}")]
    Encode {
        /// The encoding error.
        source: serde_json::Error,
    },
}

/// The MCP server of the Mokly tools.
pub struct StdioServer {
    tools: Arc<dyn Tools>,
    version: String,
}

impl StdioServer {
    /// Serve `tools`, and give `version` as the version of the server.
    pub fn new(tools: Arc<dyn Tools>, version: &str) -> Self {
        Self {
            tools,
            version: version.to_owned(),
        }
    }
}

/// The state of one session: whether `initialize` was answered, and the
/// calls that run, by their request IDs.
struct Session {
    initialized: bool,
    calls: JoinSet<(RequestId, ToolOutput)>,
    running: HashMap<RequestId, AbortHandle>,
}

/// What the session waits for.
enum Event {
    Written(Result<(), ServerError>),
    Line(io::Result<Line>),
    Ended(Result<(task::Id, (RequestId, ToolOutput)), JoinError>),
    Stop,
}

#[async_trait]
impl McpServer for StdioServer {
    async fn serve(
        &self,
        input: &mut (dyn AsyncBufRead + Send + Unpin),
        output: &mut (dyn AsyncWrite + Send + Unpin),
        stop: BoxFuture<'_, ()>,
    ) -> Result<(), ServerError> {
        let mut session = Session {
            initialized: false,
            calls: JoinSet::new(),
            running: HashMap::new(),
        };
        let result = self.run(&mut session, input, output, stop).await;
        session.calls.shutdown().await;
        result
    }
}

impl StdioServer {
    /// Wait for each event of the session in one place, so that no write of an
    /// answer hides another event. The first branches win a tie: a failed
    /// output ends the session before a stop does, and a call that ended gets
    /// its answer before the end of the input.
    async fn run(
        &self,
        session: &mut Session,
        input: &mut (dyn AsyncBufRead + Send + Unpin),
        output: &mut (dyn AsyncWrite + Send + Unpin),
        mut stop: BoxFuture<'_, ()>,
    ) -> Result<(), ServerError> {
        let mut lines = Lines::new(input);
        let (ready, answers) = mpsc::unbounded_channel();
        let mut writer = pin!(write(output, answers));
        let (ended, stopped) = loop {
            let event = tokio::select! {
                biased;
                written = &mut writer => Event::Written(written),
                () = &mut stop => Event::Stop,
                Some(ended) = session.calls.join_next_with_id() => Event::Ended(ended),
                line = lines.next() => Event::Line(line),
            };
            let answer = match event {
                Event::Written(written) => return written,
                Event::Stop => break (Ok(()), true),
                Event::Ended(ended) => session.ended(ended),
                Event::Line(Ok(Line::Message(bytes))) => self.read(session, &bytes),
                Event::Line(Ok(Line::TooLarge)) => {
                    Some(Answer::error(None, ProtocolError::TooLarge))
                }
                Event::Line(Ok(Line::End)) => break (Ok(()), false),
                Event::Line(Err(source)) => {
                    break (Err(ServerError::Input { source }), false);
                }
            };
            if let Some(answer) = answer {
                // The receiver lives in the writer, so the send cannot fail.
                let _ = ready.send(answer);
            }
        };
        session.calls.shutdown().await;
        drop(ready);
        if !stopped {
            tokio::select! {
                biased;
                written = &mut writer => return written.and(ended),
                () = stop => {}
            }
        }
        match timeout(STOP_WAIT, writer).await {
            Ok(written) => written.and(ended),
            Err(_) => ended,
        }
    }

    /// Answer one line at once, or start its tool call.
    fn read(&self, session: &mut Session, line: &[u8]) -> Option<Answer> {
        let (id, method) = match protocol::read(line) {
            Message::Refused { id, error } => return Some(Answer::error(id, error)),
            Message::Notification { cancelled } => {
                if let Some(call) = cancelled.and_then(|id| session.running.remove(&id)) {
                    call.abort();
                }
                return None;
            }
            Message::Request { id, method } => (id, method),
        };
        if session.running.contains_key(&id) {
            return Some(Answer::error(Some(id), ProtocolError::IdInUse));
        }
        let refusal = match method {
            Method::InvalidParams => ProtocolError::InvalidParams,
            Method::Initialize { .. } if session.initialized => ProtocolError::AlreadyInitialized,
            Method::Initialize { version: None } => ProtocolError::InvalidParams,
            Method::Initialize {
                version: Some(version),
            } => {
                session.initialized = true;
                return Some(Answer::initialized(id, &version, &self.version));
            }
            Method::Ping => return Some(Answer::pong(id)),
            Method::ListTools | Method::CallTool { .. } if !session.initialized => {
                ProtocolError::NotInitialized
            }
            Method::ListTools => return Some(Answer::tools(id)),
            Method::CallTool { call: Err(error) } => error,
            Method::CallTool {
                call: Ok((tool, arguments)),
            } => {
                let call = self.tools.call(tool, arguments);
                let call_id = id.clone();
                let handle = session.calls.spawn(async move { (call_id, call.await) });
                session.running.insert(id, handle);
                return None;
            }
            Method::Unknown => ProtocolError::MethodNotFound,
        };
        Some(Answer::error(Some(id), refusal))
    }
}

impl Session {
    /// The answer of a call that ended, or the internal error of a call that
    /// panicked. A cancelled call gets no answer, also when it ended before its
    /// cancellation took effect.
    fn ended(
        &mut self,
        ended: Result<(task::Id, (RequestId, ToolOutput)), JoinError>,
    ) -> Option<Answer> {
        match ended {
            Ok((task, (id, output))) => {
                let current = self
                    .running
                    .get(&id)
                    .is_some_and(|handle| handle.id() == task);
                if !current {
                    return None;
                }
                self.running.remove(&id);
                Some(Answer::call(id, output))
            }
            Err(error) => {
                // The panic hook of the process writes the panic text. The debug form in
                // `error` would hide a secret from a redactor.
                if error.is_panic() {
                    tracing::error!(task = %error.id(), "a tool call failed");
                }
                let (id, _) = self
                    .running
                    .extract_if(|_, handle| handle.id() == error.id())
                    .next()?;
                Some(Answer::error(Some(id), ProtocolError::Internal))
            }
        }
    }
}

/// Write each answer and its LF, in the order of the queue, until the queue
/// closes or a write fails.
async fn write(
    output: &mut (dyn AsyncWrite + Send + Unpin),
    mut answers: UnboundedReceiver<Answer>,
) -> Result<(), ServerError> {
    while let Some(answer) = answers.recv().await {
        let mut line = match serde_json::to_vec(&answer) {
            Ok(line) => line,
            Err(source) => return Err(ServerError::Encode { source }),
        };
        line.push(b'\n');
        let written = match output.write_all(&line).await {
            Ok(()) => output.flush().await,
            Err(source) => Err(source),
        };
        if let Err(source) = written {
            return Err(ServerError::Output { source });
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "_tests_/client.rs"]
mod client;

#[cfg(test)]
#[path = "_tests_/protocol_tests.rs"]
mod protocol_tests;

#[cfg(test)]
#[path = "_tests_/session_tests.rs"]
mod session_tests;
