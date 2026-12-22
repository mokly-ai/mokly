//! Normalize inherited standard streams before any command uses them.

use std::fmt;
use std::io;

use mokly_cli::redaction::{Computed, SafeText};
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use rustix::fs::{OFlags, fcntl_getfl, fcntl_setfl};
use rustix::io::{Errno, Result};

/// The descriptors inherited by every command.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum StandardStream {
    /// Descriptor 0.
    Input,
    /// Descriptor 1.
    Output,
    /// Descriptor 2.
    Error,
}

impl StandardStream {
    fn name(self) -> Fixed {
        match self {
            Self::Input => fixed!("standard input"),
            Self::Output => fixed!("standard output"),
            Self::Error => fixed!("standard error"),
        }
    }
}

/// Read and write the file status flags of one standard stream.
///
/// `Errno::BADF` from either call means that the descriptor is closed. On
/// Linux and macOS, the Rust runtime opens `/dev/null` on a closed descriptor
/// 0, 1 or 2 before `main`, so these calls see the null device there.
#[cfg_attr(test, unimock::unimock(api = StatusFlagsMock))]
pub(super) trait StatusFlags {
    /// Read the current file status flags.
    fn get(&self, stream: StandardStream) -> Result<OFlags>;
    /// Replace the file status flags.
    fn set(&self, stream: StandardStream, flags: OFlags) -> Result<()>;
}

/// The status flags of the descriptors of this process.
struct SystemFlags;

impl StatusFlags for SystemFlags {
    fn get(&self, stream: StandardStream) -> Result<OFlags> {
        match stream {
            StandardStream::Input => fcntl_getfl(io::stdin()),
            StandardStream::Output => fcntl_getfl(io::stdout()),
            StandardStream::Error => fcntl_getfl(io::stderr()),
        }
    }

    fn set(&self, stream: StandardStream, flags: OFlags) -> Result<()> {
        match stream {
            StandardStream::Input => fcntl_setfl(io::stdin(), flags),
            StandardStream::Output => fcntl_setfl(io::stdout(), flags),
            StandardStream::Error => fcntl_setfl(io::stderr(), flags),
        }
    }
}

/// Make each open standard stream blocking before the command starts.
///
/// Return the warning lines and write none of them, so that a warning can
/// wait until standard error is blocking too. The dispatcher writes them once
/// it knows that the command line asks for neither help nor the version.
#[must_use]
pub(super) fn make_blocking() -> Vec<SafeText> {
    #[cfg(debug_assertions)]
    if let Some(flags) = crate::test_faults::stream_flags::failing() {
        return make_streams_blocking(&flags);
    }
    make_streams_blocking(&SystemFlags)
}

/// Clear `O_NONBLOCK` on standard input, output and error, in that order.
///
/// A closed descriptor gets no warning. Each other failure adds one warning
/// line, and the loop goes on with the next stream.
fn make_streams_blocking(flags: &dyn StatusFlags) -> Vec<SafeText> {
    [
        StandardStream::Input,
        StandardStream::Output,
        StandardStream::Error,
    ]
    .into_iter()
    .filter_map(|stream| match clear_nonblock(flags, stream) {
        Ok(()) | Err(Errno::BADF) => None,
        Err(error) => Some(warning(stream, error)),
    })
    .collect()
}

fn clear_nonblock(flags: &dyn StatusFlags, stream: StandardStream) -> Result<()> {
    let current = flags.get(stream)?;
    if current.contains(OFlags::NONBLOCK) {
        flags.set(stream, current.difference(OFlags::NONBLOCK))?;
    }
    Ok(())
}

fn warning(stream: StandardStream, error: Errno) -> SafeText {
    let mut text = SafeText::from(fixed!("! Mokly could not make "));
    text.push_fixed(stream.name());
    text.push_fixed(fixed!(" blocking: "));
    text.push_computed(OsError(error));
    text.push_fixed(fixed!(".\n"));
    text
}

/// Format an operating system error number. The message holds no caller input.
struct OsError(Errno);

impl fmt::Display for OsError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Display::fmt(&io::Error::from(self.0), formatter)
    }
}

impl Computed for OsError {}

#[cfg(test)]
#[path = "_tests_/standard_streams_tests.rs"]
mod standard_streams_tests;
