//! The MCP stdio session: requests in, answers out, and the tool calls that
//! run at the same time.

use std::collections::HashMap;
use std::io;
use std::sync::Arc;

use async_trait::async_trait;
use thiserror::Error;
use tokio::io::{AsyncBufRead, AsyncWrite, AsyncWriteExt};
use tokio::task::{self, AbortHandle, JoinError, JoinSet};

use crate::BoxFuture;
use crate::tools::{ToolOutput, Tools};

use super::answers::{Answer, ProtocolError};
use super::id::RequestId;
use super::lines::{Line, Lines};
use super::protocol::{self, Message, Method};

/// Serves the MCP tools on a pair of streams.
#[async_trait]
pub trait McpServer: Send + Sync {
    /// Read the requests and write the answers until the input ends or
    /// `stop` completes, such as at a signal. Then stop each running call and
    /// return.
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
        mut stop: BoxFuture<'_, ()>,
    ) -> Result<(), ServerError> {
        let mut lines = Lines::new(input);
        let mut session = Session {
            initialized: false,
            calls: JoinSet::new(),
            running: HashMap::new(),
        };
        let result = loop {
            let event = tokio::select! {
                line = lines.next() => Event::Line(line),
                Some(ended) = session.calls.join_next_with_id() => Event::Ended(ended),
                () = &mut stop => Event::Stop,
            };
            let answer = match event {
                Event::Line(Ok(Line::End)) | Event::Stop => break Ok(()),
                Event::Line(Ok(Line::TooLarge)) => {
                    Some(Answer::error(None, ProtocolError::TooLarge))
                }
                Event::Line(Ok(Line::Message(bytes))) => self.read(&mut session, &bytes),
                Event::Line(Err(source)) => break Err(ServerError::Input { source }),
                Event::Ended(ended) => session.ended(ended),
            };
            if let Some(answer) = answer
                && let Err(error) = write(output, &answer).await
            {
                break Err(error);
            }
        };
        session.calls.shutdown().await;
        result
    }
}

impl StdioServer {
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
    /// The answer of a call that ended. A cancelled call gets no answer, also
    /// when it ended before its cancellation took effect.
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
                if error.is_panic() {
                    tracing::error!(%error, "a tool call failed");
                }
                self.running.retain(|_, handle| handle.id() != error.id());
                None
            }
        }
    }
}

/// Write one answer and its LF.
async fn write(
    output: &mut (dyn AsyncWrite + Send + Unpin),
    answer: &Answer,
) -> Result<(), ServerError> {
    let mut line = match serde_json::to_vec(answer) {
        Ok(line) => line,
        Err(source) => return Err(ServerError::Encode { source }),
    };
    line.push(b'\n');
    let written = match output.write_all(&line).await {
        Ok(()) => output.flush().await,
        Err(source) => Err(source),
    };
    match written {
        Ok(()) => Ok(()),
        Err(source) => Err(ServerError::Output { source }),
    }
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
