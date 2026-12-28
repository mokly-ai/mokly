//! One step for each planned end of a process: idle release, recycle, and root switch.
//!
//! The slot stays leased and the control stays registered until the exit is confirmed.
//! So a stop reaches the process at each moment, and no replacement runs beside it.

use crate::error::{Error, Result};
use crate::pool::Pool;
use crate::pool_state::{Slot, State};
use crate::pool_timing::Reason;
use crate::workers::{Spawned, WorkerControl};

/// How a planned end asks a process to exit.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Signal {
    /// The process drains its work within the grace period.
    Shutdown,
    /// The process ends at once.
    Kill,
}

/// The first failure of a planned end, and whether the process still ended.
pub(super) struct RetireFailure {
    pub(super) error: Error,
    /// Without a confirmed exit the slot is out of use, and the pool keeps the control.
    pub(super) confirmed: bool,
}

impl Signal {
    pub(super) fn send(self, control: &dyn WorkerControl) -> Result<()> {
        match self {
            Self::Kill => control.kill(),
            Self::Shutdown => control.shutdown().inspect_err(|_| fallback(control)),
        }
    }
}

fn fallback(control: &dyn WorkerControl) {
    if let Err(error) = control.kill() {
        tracing::warn!(%error, "sidecar fallback kill failed");
    }
}

impl Slot {
    /// The process of a slot that no request uses again.
    pub(super) fn into_process(self) -> Spawned {
        Spawned {
            worker: self.worker,
            control: self.control,
        }
    }
}

impl Pool {
    /// End the process of a leased slot, and wait until its exit is confirmed.
    pub(super) fn retire(
        &self,
        index: usize,
        process: Spawned,
        signal: Signal,
        reason: Reason,
    ) -> std::result::Result<(), RetireFailure> {
        let span = (!self.lock().stopped).then(|| reason.stop());
        let _scope = span.as_ref().map(tracing::Span::enter);
        let sent = signal.send(process.control.as_ref());
        let deadline = self.exit_deadline(signal);
        let ended = self.confirm_exit(index, process, signal, sent, deadline);
        if ended.is_ok()
            && let Some(span) = &span
        {
            span.record("status", "ok");
        }
        ended
    }

    /// The end of the grace period; a killed process of a stopped pool gets none.
    pub(super) fn exit_deadline(&self, signal: Signal) -> u64 {
        let now = self.clock.now_ms();
        if signal == Signal::Kill && self.lock().stopped {
            now
        } else {
            now.saturating_add(2_000)
        }
    }

    /// Wait for the exit of a process whose stop signal was `sent`. A confirmed exit
    /// leaves the slot empty for its owner. Any other slot goes out of use.
    pub(super) fn confirm_exit(
        &self,
        index: usize,
        process: Spawned,
        signal: Signal,
        sent: Result<()>,
        deadline: u64,
    ) -> std::result::Result<(), RetireFailure> {
        let finished = process.control.finish(deadline);
        let confirmed = finished.is_ok();
        if signal == Signal::Shutdown
            && let Err(error) = &finished
        {
            fallback(process.control.as_ref());
            process.worker.exit_unconfirmed(error);
        }
        // The registry then holds the last control outside a running stop. Its drop signals the
        // process tree under the lock, so a stop finds the control or a tree that got its signal.
        drop(process);
        let mut state = self.lock();
        if confirmed {
            state.controls.remove(&index);
            state.source_roots.remove(&index);
        } else {
            state.retired.insert(index);
            let State {
                affinity,
                source_roots,
                ..
            } = &mut *state;
            // A context of another root never reached this process, so another slot can take it.
            let root = source_roots.get(&index);
            affinity.retain(|_, affinity| {
                affinity.index != index || Some(&affinity.source_root) == root
            });
            if state.retired.len() == self.options.size.get() {
                state.exhausted = !state.stopped;
                state.stopped = true;
                state.recipes.clear();
            }
            self.ready.notify_all();
        }
        sent.and(finished)
            .map_err(|error| RetireFailure { error, confirmed })
    }
}
