//! Capture the lines that the host flushes to its protocol writer.

use std::io::{self, Write};
use std::sync::{Arc, Mutex};

use super::stdout::{Enqueued, ProtocolOutput, Rule};

#[derive(Clone, Default)]
pub(super) struct Capture(Arc<Mutex<State>>);

#[derive(Default)]
struct State {
    flushed: Vec<String>,
    pending: Vec<u8>,
    fail_next_write: bool,
}

impl Capture {
    pub(super) fn snapshot(&self) -> Vec<String> {
        self.0.lock().unwrap().flushed.clone()
    }

    pub(super) fn take(&self) -> Vec<String> {
        let mut state = self.0.lock().unwrap();
        assert!(state.pending.is_empty(), "unflushed host output");
        std::mem::take(&mut state.flushed)
    }

    pub(super) fn fail_next_write(&self) {
        self.0.lock().unwrap().fail_next_write = true;
    }
}

impl Write for Capture {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let mut state = self.0.lock().unwrap();
        if std::mem::take(&mut state.fail_next_write) {
            return Err(io::Error::from(io::ErrorKind::BrokenPipe));
        }
        state.pending.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        let mut state = self.0.lock().unwrap();
        if !state.pending.is_empty() {
            let bytes = std::mem::take(&mut state.pending);
            state.flushed.push(String::from_utf8(bytes).unwrap());
        }
        Ok(())
    }
}

impl ProtocolOutput for Capture {
    fn send(&mut self, _: Rule, line: Vec<u8>) -> Enqueued {
        let _ = self.write_all(&line);
        let _ = self.flush();
        Enqueued::Continue
    }
}
