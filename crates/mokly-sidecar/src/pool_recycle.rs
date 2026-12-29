//! Sidecar recycling and retirement preserve each slot's replacement state.

use std::sync::Mutex;

use crate::error::Result;
use crate::pool::Pool;
use crate::pool_cleanup;
use crate::pool_options::Recycling;
use crate::pool_retirement::Signal;
use crate::pool_state::{Slot, State};
use crate::pool_timing::Reason;
use crate::workers::WorkerControl;

/// Serve retires a process after this many renders complete.
const RENDER_LIMIT: u64 = 500;

impl Pool {
    /// Set the recycling policy for processes in this pool.
    pub fn with_recycling(mut self, recycling: Recycling) -> Self {
        self.recycling = recycling;
        self
    }

    /// Render count at which this pool retires a process, if it uses a count.
    pub fn render_limit(&self) -> Option<u64> {
        match self.recycling {
            Recycling::RenderCountAndMemory => Some(RENDER_LIMIT),
            Recycling::MemoryOnly => None,
        }
    }

    pub(super) fn recycle(&self, index: usize, slot: &mut Option<Slot>) {
        let Some(current) = slot.as_mut() else {
            return;
        };
        current.requests += 1;
        let due = self
            .lock()
            .memory
            .entry(index)
            .or_default()
            .due(current.requests);
        let memory = if due {
            current.worker.resident_bytes().ok()
        } else {
            None
        };
        let pressure = match memory {
            Some(bytes) => self
                .lock()
                .memory
                .entry(index)
                .or_default()
                .sample(current.requests, bytes),
            None => None,
        };
        if pressure == Some(true) {
            current.worker.memory_pressure();
        }
        if self
            .render_limit()
            .is_none_or(|limit| current.renders < limit)
            && pressure.is_none()
        {
            return;
        }
        self.lock()
            .replacement_reasons
            .insert(index, Reason::Recycle);
        if let Some(current) = slot.take()
            && let Err(failure) = self.retire(
                index,
                current.into_process(),
                Signal::Shutdown,
                Reason::Recycle,
            )
        {
            tracing::warn!(error = %failure.error, "sidecar recycle failed");
        }
    }
}

/// End a process that a failure left unusable, so that the next request in its slot starts a
/// new one. The release thread holds no pool, so the rule needs only the shared state.
pub(super) fn replace(
    state: &Mutex<State>,
    index: usize,
    control: &dyn WorkerControl,
) -> Result<()> {
    let stopped = {
        let mut state = pool_cleanup::lock(state);
        state.replacement_reasons.insert(index, Reason::Replacement);
        state.stopped
    };
    if stopped {
        control.kill()?;
    } else {
        Reason::Replacement.kill(control)?;
    }
    // After a failed kill the process can still hold its contexts, so they stay on the slot.
    pool_cleanup::lock(state).end_contexts(index);
    Ok(())
}
