//! Bound worker source reads per side to preserve sidecar source-root affinity.

use std::cell::Cell;
use std::sync::{Condvar, Mutex};

use mokly_model::review_affected::ReviewSide;

thread_local! {
    /// Side-read permits held by reads on this thread, including nested comparison work.
    static HELD_PERMITS: Cell<usize> = const { Cell::new(0) };
}

/// Limit uncaptured reads per root. A full sidecar pool can restart an idle
/// sidecar of the other root when no sidecar of the requested root is idle.
pub(crate) struct SideReadLimit {
    limit: usize,
    active: Mutex<[usize; 2]>,
    released: Condvar,
}

impl SideReadLimit {
    /// Leave capacity for both roots, with at least one reader for each side.
    pub(crate) fn new(capture_capacity: usize) -> Self {
        Self {
            limit: (capture_capacity / 2).max(1),
            active: Mutex::new([0, 0]),
            released: Condvar::new(),
        }
    }

    /// Run a source read with a side permit, or reuse this thread's held permit.
    pub(crate) fn read<T>(&self, side: ReviewSide, read: impl FnOnce() -> T) -> T {
        if HELD_PERMITS.with(|held| held.get() != 0) {
            return read();
        }
        let index = usize::from(side == ReviewSide::After);
        let _permit = {
            let mut active = self
                .active
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            while active[index] >= self.limit {
                active = self
                    .released
                    .wait(active)
                    .unwrap_or_else(|error| error.into_inner());
            }
            active[index] += 1;
            HELD_PERMITS.with(|held| held.set(held.get() + 1));
            Permit { limit: self, index }
        };
        read()
    }
}

/// Release the side permit and the current thread's ownership on every exit.
struct Permit<'a> {
    limit: &'a SideReadLimit,
    index: usize,
}

impl Drop for Permit<'_> {
    fn drop(&mut self) {
        let mut active = self
            .limit
            .active
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        active[self.index] -= 1;
        HELD_PERMITS.with(|held| held.set(held.get() - 1));
        self.limit.released.notify_all();
    }
}

/// Apply a side bound only when the caller uses worker source preparation.
pub(crate) fn read<T>(
    limit: Option<&SideReadLimit>,
    side: ReviewSide,
    read: impl FnOnce() -> T,
) -> T {
    match limit {
        Some(limit) => limit.read(side, read),
        None => read(),
    }
}

#[cfg(test)]
#[path = "_tests_/comparison_read_limit_tests.rs"]
mod comparison_read_limit_tests;
