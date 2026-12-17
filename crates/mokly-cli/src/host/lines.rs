//! Own the output order and the last published state of each line type.

use std::sync::{Mutex, PoisonError};

use mokly_host_protocol::{HostLine, RequestError, ServeState};
use mokly_link::wire::Branch;

use crate::version::VERSION;

use super::stdout::{Enqueued, ProtocolOutput, Rule};

/// The line sequence for one host. Its first three lines describe the initial state.
pub(super) struct Lines(Mutex<Stream>);

struct Stream {
    output: Box<dyn ProtocolOutput>,
    serve: ServeState,
    branch: Option<Branch>,
    closed: bool,
}

impl Lines {
    /// Write hello, then the initial serve and branch lines.
    pub(super) fn start(mut output: Box<dyn ProtocolOutput>, branch: Option<Branch>) -> Self {
        let serve = ServeState::Starting;
        write(
            output.as_mut(),
            HostLine::Hello {
                host_version: 1,
                version: VERSION,
            },
        );
        write(output.as_mut(), HostLine::Serve { state: &serve });
        write(
            output.as_mut(),
            HostLine::Branch {
                branch: branch.as_ref().map(Branch::as_str),
            },
        );
        Self(Mutex::new(Stream {
            output,
            serve,
            branch,
            closed: false,
        }))
    }

    /// Write each distinct serve state.
    pub(super) fn serve(&self, state: ServeState) {
        let mut stream = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if !stream.closed && stream.serve != state {
            write(stream.output.as_mut(), HostLine::Serve { state: &state });
            stream.serve = state;
        }
    }

    /// Write each distinct wire branch.
    pub(super) fn branch(&self, branch: Option<Branch>) {
        let mut stream = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if !stream.closed && stream.branch != branch {
            write(
                stream.output.as_mut(),
                HostLine::Branch {
                    branch: branch.as_ref().map(Branch::as_str),
                },
            );
            stream.branch = branch;
        }
    }

    /// Queue one answer with the same ID and return its budget status.
    pub(super) fn answer(&self, id: &str, error: Option<RequestError>) -> Enqueued {
        let mut stream = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if stream.closed {
            return Enqueued::Continue;
        }
        write(
            stream.output.as_mut(),
            HostLine::Answer {
                id,
                error,
                result: None,
            },
        )
    }

    /// Publish goodbye and close the stream to all later lines.
    pub(super) fn goodbye(&self) {
        let mut stream = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if !stream.closed {
            stream.closed = true;
            write(stream.output.as_mut(), HostLine::Goodbye);
        }
    }
}

fn write(output: &mut dyn ProtocolOutput, line: HostLine<'_>) -> Enqueued {
    if let Ok(mut bytes) = serde_json::to_vec(&line) {
        bytes.push(b'\n');
        return output.send(waiting_rule(&line), bytes);
    }
    Enqueued::Continue
}

/// Select the waiting rule for every protocol line kind.
fn waiting_rule(line: &HostLine<'_>) -> Rule {
    match line {
        HostLine::Hello { .. } | HostLine::Goodbye => Rule::Keep,
        HostLine::Serve { .. } => Rule::Serve,
        HostLine::Branch { .. } => Rule::Branch,
        HostLine::Answer { .. } => Rule::Answer,
    }
}

#[cfg(test)]
#[path = "_tests_/lines_tests.rs"]
mod lines_tests;
