//! Sidecar recycling and retirement preserve each slot's replacement state.

use crate::error::{Error, Result};
use crate::pool::Pool;
use crate::pool_options::Recycling;
use crate::pool_state::Slot;
use crate::pool_timing::Reason;
use crate::workers::WorkerControl;

/// Serve retires a process after this many renders complete.
const RENDER_LIMIT: u64 = 500;

pub(super) struct DrainFailure {
    pub(super) shutdown: Error,
    pub(super) kill: Option<Box<Error>>,
}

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
        let stopped = {
            let mut state = self.lock();
            state.replacement_reasons.insert(index, Reason::Recycle);
            state.stopped
        };
        let span = (!stopped).then(|| Reason::Recycle.stop());
        let _scope = span.as_ref().map(tracing::Span::enter);
        if let Err(DrainFailure { shutdown, kill }) = self.drain_worker(current.control.as_ref()) {
            tracing::warn!(error = %shutdown, "sidecar recycle shutdown failed");
            if let Some(error) = kill {
                tracing::warn!(%error, "sidecar recycle kill failed");
            }
        } else if let Some(span) = &span {
            span.record("status", "ok");
        }
        *slot = None;
    }

    /// End a worker with the recycle grace period and kill it on a drain failure.
    pub(super) fn drain_worker(
        &self,
        control: &dyn WorkerControl,
    ) -> std::result::Result<(), DrainFailure> {
        match control
            .shutdown()
            .and_then(|()| control.finish(self.clock.now_ms().saturating_add(2_000)))
        {
            Ok(()) => Ok(()),
            Err(shutdown) => Err(DrainFailure {
                shutdown,
                kill: control.kill().err().map(Box::new),
            }),
        }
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
