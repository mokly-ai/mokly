//! One bounded pass over a whole file. The stop of Serve ends it between two chunks.

use std::io::{self, Read, Write};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use xxhash_rust::xxh3::Xxh3Default;

use crate::error::{InternalError, Result};
use crate::validator::Fingerprint;

/// The reader of every whole-file pass: a copy, a digest, and an encode.
#[derive(Clone)]
pub(crate) struct FilePass {
    closed: Arc<AtomicBool>,
}

impl FilePass {
    /// Watch the flag that the workers set before they wait for their jobs.
    pub(crate) fn new(closed: Arc<AtomicBool>) -> Self {
        Self { closed }
    }

    /// Give each chunk of `input` to `output`, and fingerprint the input. A pass that the stop
    /// ends gives `None`, so its caller drops the partial output and records nothing.
    pub(crate) fn run(
        &self,
        input: &mut dyn Read,
        output: &mut dyn Write,
    ) -> Result<Option<Fingerprint>> {
        let mut length = 0;
        let mut xxh3 = Xxh3Default::new();
        let mut buffer = vec![0; 64 * 1024];
        loop {
            if self.closed.load(Ordering::SeqCst) {
                return Ok(None);
            }
            let count = match input.read(&mut buffer) {
                Ok(0) => break,
                Ok(count) => count,
                Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
                Err(source) => return Err(InternalError::Io { source }.into()),
            };
            let bytes = &buffer[..count];
            if let Err(source) = output.write_all(bytes) {
                return Err(InternalError::Io { source }.into());
            }
            length += count as u64;
            xxh3.update(bytes);
        }
        Ok(Some(Fingerprint {
            length,
            xxh3: xxh3.digest128(),
        }))
    }
}
