//! A host's lifeline stops Serve, as a stop signal does, when Serve's standard input ends.
//!
//! A host opts in with `MOKLY_LIFELINE=stdin` and gives Serve a pipe or a socket as standard
//! input. A named thread blocks in reads of that input and ignores the bytes. End-of-file, or
//! a read failure other than an interruption, sends Serve's stop request. A request that Serve
//! cannot honour gives one warning, and Serve then runs without a lifeline.

use std::ffi::OsStr;
use std::io;
#[cfg(unix)]
use std::thread;

use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::SafeText;
use mokly_model::fixed;
#[cfg(unix)]
use rustix::fs::{FileType, fstat};
#[cfg(unix)]
use rustix::io::{Errno, read};
use tokio::sync::watch;

/// The environment variable through which a host asks for a lifeline.
pub(super) const VARIABLE: &str = "MOKLY_LIFELINE";

/// The one value that asks for a lifeline on standard input.
const STDIN: &str = "stdin";

/// The kind of Serve's standard input, as the lifeline rule sees it.
#[cfg_attr(
    not(test),
    expect(
        dead_code,
        reason = "each platform constructs only the kinds of input that it can have"
    )
)]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) enum Input {
    /// A pipe or a socket, which ends when the host closes its write end.
    Pipe,
    /// A terminal, a device such as `/dev/null`, a regular file, or a closed descriptor.
    Other,
    /// Standard input on a platform without lifelines.
    Unsupported,
}

/// The lifeline that Serve runs with.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) enum Lifeline {
    /// Serve runs without a lifeline.
    Off,
    /// Serve stops when its standard input ends.
    Stdin,
}

/// Why Serve runs without the lifeline that the host asked for.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) enum Warning {
    /// The value is not `stdin`.
    UnknownValue,
    /// Standard input is not a pipe or a socket.
    NoPipe,
    /// The platform has no lifelines.
    Unsupported,
}

impl Warning {
    /// Format the warning as Serve's other warnings: a `[mokly/warning]` line in plain text
    /// and in the JSON reporter mode, and a bounded `!` line in rich text. Its words are fixed
    /// text, so no secret can change them.
    pub(super) fn line(self, style: &Style) -> SafeText {
        let mut text = SafeText::from(style.mode.warning_prefix());
        text.push_fixed(match self {
            Self::UnknownValue => {
                fixed!("MOKLY_LIFELINE must be stdin. Serve runs without a lifeline.")
            }
            Self::NoPipe => fixed!(
                "MOKLY_LIFELINE=stdin needs a pipe as standard input. Serve runs without a lifeline."
            ),
            Self::Unsupported => {
                fixed!("MOKLY_LIFELINE does not work on Windows. Serve runs without a lifeline.")
            }
        });
        let line = if style.mode == Mode::Plain {
            text
        } else {
            text.bounded(style.columns)
        };
        line + &SafeText::from(fixed!("\n"))
    }
}

#[cfg(unix)]
impl From<FileType> for Input {
    fn from(kind: FileType) -> Self {
        match kind {
            FileType::Fifo | FileType::Socket => Self::Pipe,
            _ => Self::Other,
        }
    }
}

/// Choose the lifeline from the host's value and the kind of standard input.
///
/// An unset or empty value asks for no lifeline. Only the exact bytes `stdin` ask for one.
pub(super) fn choose(value: Option<&OsStr>, input: Input) -> Result<Lifeline, Warning> {
    let Some(value) = value.filter(|value| !value.is_empty()) else {
        return Ok(Lifeline::Off);
    };
    match input {
        Input::Unsupported => Err(Warning::Unsupported),
        _ if value != STDIN => Err(Warning::UnknownValue),
        Input::Pipe => Ok(Lifeline::Stdin),
        Input::Other => Err(Warning::NoPipe),
    }
}

/// Classify standard input. A descriptor that `fstat` cannot read counts as other input.
#[cfg(unix)]
pub(super) fn input() -> Input {
    match fstat(io::stdin()) {
        Ok(status) => Input::from(FileType::from_raw_mode(status.st_mode)),
        Err(_) => Input::Other,
    }
}

/// Classify standard input on a platform without lifelines.
#[cfg(not(unix))]
pub(super) fn input() -> Input {
    Input::Unsupported
}

/// Standard input as the lifeline watch reads it.
#[cfg(unix)]
#[cfg_attr(test, unimock::unimock(api = LifelineStdinMock))]
pub(super) trait LifelineStdin: Send + Sync {
    /// Read the next bytes, and return their count, 0 at end-of-file, or the failure.
    fn read(&self) -> Result<usize, Errno>;
}

/// The standard input of the process, read past the buffer and the lock of `std`.
#[cfg(unix)]
pub(super) struct UnixStdin;

#[cfg(unix)]
impl LifelineStdin for UnixStdin {
    fn read(&self) -> Result<usize, Errno> {
        let mut buffer = [0; 512];
        read(io::stdin(), &mut buffer)
    }
}

/// Start the watch of the lifeline beside the stop signals.
///
/// The named thread blocks in reads of standard input, so it never holds the runtime shutdown.
/// Nothing joins it: the process exit ends it.
#[cfg(unix)]
pub(super) fn start(
    lifeline: Lifeline,
    stdin: Box<dyn LifelineStdin>,
    stop: watch::Sender<bool>,
) -> io::Result<()> {
    match lifeline {
        Lifeline::Off => Ok(()),
        Lifeline::Stdin => {
            thread::Builder::new()
                .name("mokly-lifeline".into())
                .spawn(move || {
                    wait_for_end(stdin);
                    stop.send_replace(true);
                })?;
            Ok(())
        }
    }
}

/// Only Unix standard input carries a lifeline, so no other platform watches one.
#[cfg(not(unix))]
pub(super) fn start(_: Lifeline, _: watch::Sender<bool>) -> io::Result<()> {
    Ok(())
}

/// Read until a read returns end-of-file or fails. Bytes and interruptions read again.
/// The loop consumes the input, so the watch releases it before its stop request.
#[cfg(unix)]
fn wait_for_end(stdin: Box<dyn LifelineStdin>) {
    while matches!(stdin.read(), Ok(1..) | Err(Errno::INTR)) {}
}

#[cfg(test)]
#[path = "_tests_/serve_lifeline_tests.rs"]
mod serve_lifeline_tests;
