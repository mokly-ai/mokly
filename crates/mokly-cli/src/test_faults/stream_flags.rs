//! A debug fault for the blocking step of the standard streams.

use rustix::fs::OFlags;
use rustix::io::{Errno, Result};

use crate::standard_streams::{StandardStream, StatusFlags};

use super::Faults;

/// Status flags whose every call fails, as a refused `fcntl` call would.
pub(crate) struct FailingFlags;

impl StatusFlags for FailingFlags {
    fn get(&self, _: StandardStream) -> Result<OFlags> {
        Err(Errno::PERM)
    }

    fn set(&self, _: StandardStream, _: OFlags) -> Result<()> {
        Err(Errno::PERM)
    }
}

/// The failing flags, when `MOKLY_TEST_STATIC_FAULTS` names `stream-flags`.
pub(crate) fn failing() -> Option<FailingFlags> {
    Faults::environment()
        .has("stream-flags")
        .then_some(FailingFlags)
}
