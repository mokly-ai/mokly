//! The DevTools protocol over the pipe of one browser: commands with their
//! answers, and the events that come between them.

use std::collections::VecDeque;

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;
use tokio::io::{AsyncRead, AsyncWrite};

use super::commands::Command;
use super::frames::{FrameError, FrameReader, write_frame};

/// The most events that the connection keeps while it waits for an answer.
const EVENT_LIMIT: usize = 1024;

/// Why a DevTools step failed.
#[derive(Debug, Error)]
pub enum CdpError {
    /// The browser ended its pipe, or the pipe failed.
    #[error("[mokly-mcp/browser] the browser ended its pipe")]
    Closed,
    /// A message of the browser passed 64 MiB.
    #[error("[mokly-mcp/browser] a message of the browser passed 64 MiB")]
    TooLarge,
    /// The browser refused a command, or a script threw an error.
    #[error("[mokly-mcp/browser] the browser refused a step")]
    Failed {
        /// The message of the browser.
        message: String,
    },
    /// A message of the browser has a shape that the server cannot read.
    #[error("[mokly-mcp/browser] a message of the browser cannot be read")]
    Answer {
        /// The decoding error.
        source: serde_json::Error,
    },
    /// A command could not be encoded.
    #[error("[mokly-mcp/browser] a command could not be encoded")]
    Encode {
        /// The encoding error.
        source: serde_json::Error,
    },
    /// The browser could not load the document.
    #[error("[mokly-mcp/browser] the document did not load")]
    Load {
        /// The error text of the browser.
        error_text: String,
    },
    /// The response of the document has an HTTP status other than 200, so
    /// the page shows the error body of serve, not the document.
    #[error("[mokly-mcp/browser] serve answered {status} for the document")]
    Status {
        /// The HTTP status of the response.
        status: u16,
    },
}

impl CdpError {
    /// The cause in the text of a failed picture.
    pub(super) fn detail(&self) -> String {
        match self {
            Self::Closed => "the browser ended its pipe".into(),
            Self::TooLarge => "a message of the browser passed 64 MiB".into(),
            Self::Failed { message } => message.clone(),
            Self::Answer { source } | Self::Encode { source } => source.to_string(),
            Self::Load { error_text } => error_text.clone(),
            Self::Status { status } => format!("serve answered {status} for the document"),
        }
    }
}

/// One event: its method and its session.
#[derive(Debug, PartialEq, Eq)]
struct Event {
    method: String,
    session: Option<String>,
}

/// One message of the browser: an answer has an ID, an event has none.
#[derive(Debug, Deserialize)]
struct Incoming {
    id: Option<u64>,
    method: Option<String>,
    #[serde(rename = "sessionId")]
    session: Option<String>,
    result: Option<Value>,
    error: Option<Refusal>,
}

/// The error of an answer.
#[derive(Debug, Deserialize)]
struct Refusal {
    message: String,
}

/// One command message.
#[derive(Serialize)]
struct Outgoing<'a> {
    id: u64,
    #[serde(flatten)]
    command: &'a Command<'a>,
    #[serde(rename = "sessionId", skip_serializing_if = "Option::is_none")]
    session: Option<&'a str>,
}

/// A DevTools connection over the two pipe ends of one browser.
pub(super) struct Cdp {
    reader: FrameReader,
    output: Box<dyn AsyncWrite + Send + Unpin>,
    next_id: u64,
    events: VecDeque<Event>,
    message: Vec<u8>,
}

impl Cdp {
    /// Read `input` with a limit for each message, and write `output`.
    pub(super) fn new(
        input: Box<dyn AsyncRead + Send + Unpin>,
        output: Box<dyn AsyncWrite + Send + Unpin>,
        limit: usize,
    ) -> Self {
        Self {
            reader: FrameReader::new(input, limit),
            output,
            next_id: 1,
            events: VecDeque::new(),
            message: Vec::new(),
        }
    }

    /// Send a command, on a session when one is given, and decode the result of
    /// its answer. The events that come before the answer wait for `event`.
    pub(super) async fn call<T: DeserializeOwned>(
        &mut self,
        session: Option<&str>,
        command: &Command<'_>,
    ) -> Result<T, CdpError> {
        let id = self.next_id;
        self.next_id += 1;
        let outgoing = Outgoing {
            id,
            command,
            session,
        };
        let message = match serde_json::to_vec(&outgoing) {
            Ok(message) => message,
            Err(source) => return Err(CdpError::Encode { source }),
        };
        if write_frame(self.output.as_mut(), &message).await.is_err() {
            return Err(CdpError::Closed);
        }
        loop {
            let incoming = self.next().await?;
            match incoming.id {
                Some(answered) if answered == id => return outcome(incoming),
                Some(_) => {}
                None => self.keep(incoming),
            }
        }
    }

    /// Wait for an event of a session. An event that came during a command
    /// counts.
    pub(super) async fn event(&mut self, session: &str, method: &str) -> Result<(), CdpError> {
        let wanted = Event {
            method: method.to_owned(),
            session: Some(session.to_owned()),
        };
        if let Some(index) = self.events.iter().position(|event| *event == wanted) {
            self.events.remove(index);
            return Ok(());
        }
        loop {
            let incoming = self.next().await?;
            if incoming.id.is_none()
                && incoming.method.as_deref() == Some(method)
                && incoming.session.as_deref() == Some(session)
            {
                return Ok(());
            }
        }
    }

    /// Drop the events that came so far.
    pub(super) fn forget_events(&mut self) {
        self.events.clear();
    }

    /// Read and decode the next message.
    async fn next(&mut self) -> Result<Incoming, CdpError> {
        match self.reader.next(&mut self.message).await {
            Ok(true) => {}
            Ok(false) | Err(FrameError::Read { .. } | FrameError::Truncated) => {
                return Err(CdpError::Closed);
            }
            Err(FrameError::TooLarge) => return Err(CdpError::TooLarge),
        }
        match serde_json::from_slice(&self.message) {
            Ok(incoming) => Ok(incoming),
            Err(source) => Err(CdpError::Answer { source }),
        }
    }

    /// Keep an event for a later `event`, up to the limit of kept events.
    fn keep(&mut self, incoming: Incoming) {
        let Some(method) = incoming.method else {
            return;
        };
        if self.events.len() == EVENT_LIMIT {
            self.events.pop_front();
        }
        self.events.push_back(Event {
            method,
            session: incoming.session,
        });
    }
}

/// The result of an answer, or the error that the browser gave.
fn outcome<T: DeserializeOwned>(incoming: Incoming) -> Result<T, CdpError> {
    if let Some(refusal) = incoming.error {
        return Err(CdpError::Failed {
            message: refusal.message,
        });
    }
    match serde_json::from_value(incoming.result.unwrap_or(Value::Null)) {
        Ok(result) => Ok(result),
        Err(source) => Err(CdpError::Answer { source }),
    }
}

#[cfg(test)]
#[path = "_tests_/cdp_tests.rs"]
mod cdp_tests;
