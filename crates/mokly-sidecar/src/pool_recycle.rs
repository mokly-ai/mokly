//! Sidecar recycling and retirement preserve each slot's replacement state.

use crate::error::Result;
use crate::pool::Pool;
use crate::pool_options::Recycling;
use crate::pool_state::Slot;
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
    pub(super) fn render_limit(&self) -> Option<u64> {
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
        let stopped = {
            let mut state = self.lock();
            state.replacement_reasons.insert(index, Reason::Recycle);
            state.stopped
        };
        let span = (!stopped).then(|| Reason::Recycle.stop());
        let _scope = span.as_ref().map(tracing::Span::enter);
        let drained = current.control.shutdown().and_then(|()| {
            current
                .control
                .finish(self.clock.now_ms().saturating_add(2_000))
        });
        if let Err(error) = drained {
            tracing::warn!(%error, "sidecar recycle shutdown failed");
            if let Err(error) = current.control.kill() {
                tracing::warn!(%error, "sidecar recycle kill failed");
            }
        } else if let Some(span) = &span {
            span.record("status", "ok");
        }
        *slot = None;
    }

    /// End a process that a failure left unusable, so that the next request replaces it.
    pub(super) fn replace(&self, index: usize, control: &dyn WorkerControl) -> Result<()> {
        let stopped = {
            let mut state = self.lock();
            state.replacement_reasons.insert(index, Reason::Replacement);
            state.stopped
        };
        if stopped {
            control.kill()
        } else {
            Reason::Replacement.kill(control)
        }
    }
}
