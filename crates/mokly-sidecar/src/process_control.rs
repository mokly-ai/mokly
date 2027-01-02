//! Shared process-tree control, shutdown enqueueing, and the last kill of the tree.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, SyncSender};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, Weak};

use mokly_platform::error;
use mokly_platform::processes::ProcessGroup;

use crate::codec::encode;
use crate::error::{InternalError, Result};
use crate::methods::{Call, Empty};
use crate::process_clock::Wait;
use crate::process_memory::ResidentMemory;
use crate::process_startup::StartupTiming;
use crate::wire::Request;
use crate::workers::WorkerControl;

pub(super) struct ProcessControl {
    pub(super) memory: Arc<dyn ResidentMemory>,
    pub(super) discover_memory: Arc<AtomicBool>,
    pub(super) group: Arc<dyn ProcessGroup>,
    pub(super) outgoing: SyncSender<Vec<u8>>,
    pub(super) exited: Mutex<Receiver<()>>,
    pub(super) drained: Mutex<Receiver<()>>,
    pub(super) clock: Arc<dyn Wait>,
    pub(super) startup: Weak<StartupTiming>,
    /// The process exited and its tree got its last kill, so no signal follows.
    pub(super) ended: Mutex<bool>,
}

impl ProcessControl {
    fn kill_group(&self) -> error::Result<()> {
        let startup = self.startup.upgrade();
        let span = startup.as_ref().map(|startup| startup.active());
        let _scope = span.as_ref().map(tracing::Span::enter);
        let result = self.group.kill();
        if let Some(startup) = &startup {
            startup.observe(result.is_ok());
        }
        result
    }

    /// Kill what an exited process left of its tree. The exit is confirmed, so a failure is no
    /// failure of the end, and the drop sends the kill again.
    fn end_tree(&self) {
        if let Err(error) = self.signal(true) {
            tracing::debug!(%error, "last kill of an exited sidecar tree failed");
        }
    }

    /// Kill the tree unless it got its last kill. The lock covers the check and the signal, so
    /// no kill of another thread can follow the `last` one.
    fn signal(&self, last: bool) -> error::Result<()> {
        let mut ended = self.lock_ended();
        if *ended {
            return Ok(());
        }
        self.kill_group()?;
        *ended = last;
        Ok(())
    }

    fn lock_ended(&self) -> MutexGuard<'_, bool> {
        self.ended.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl WorkerControl for ProcessControl {
    fn resident_bytes(&self) -> Result<u64> {
        self.memory
            .resident_bytes(self.discover_memory.load(Ordering::Relaxed))
    }

    fn shutdown(&self) -> Result<()> {
        let frame = encode(&Request {
            id: 9_007_199_254_740_991,
            quiet: false,
            call: Call::Shutdown(Empty {}),
        })?;
        if self.outgoing.try_send(frame).is_err() {
            self.kill()?;
        }
        Ok(())
    }

    fn kill(&self) -> Result<()> {
        self.signal(false)
            .map_err(|source| InternalError::Platform { source }.into())
    }

    fn finish(&self, deadline: u64) -> Result<()> {
        let receiver = self.exited.lock().unwrap_or_else(PoisonError::into_inner);
        if !self.clock.exited(&receiver, deadline) {
            self.kill()?;
            self.clock.exited_after_kill(&receiver);
        } else {
            let drained = self.drained.lock().unwrap_or_else(PoisonError::into_inner);
            if !self.clock.drained(&drained, deadline) {
                self.kill()?;
            }
        }
        self.end_tree();
        Ok(())
    }

    fn tree_ended(&self) -> bool {
        *self.lock_ended()
    }

    /// The process can end before its kill returns. The lock waits for that kill.
    fn killed(&self) -> bool {
        let _ended = self.lock_ended();
        self.group.root_killed()
    }
}

/// A process that no caller finished still gets its kill.
impl Drop for ProcessControl {
    fn drop(&mut self) {
        if let Err(error) = self.signal(true) {
            tracing::warn!(%error, "could not stop sidecar tree");
        }
    }
}

#[cfg(test)]
#[path = "_tests_/process_control_tests.rs"]
mod process_control_tests;
