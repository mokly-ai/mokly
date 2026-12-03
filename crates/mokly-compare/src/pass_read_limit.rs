//! Bound the build view pass's reads by side while the sidecar pool is shared.

use std::cell::Cell;
use std::sync::{Condvar, Mutex};

use mokly_model::review_affected::ReviewSide;

thread_local! {
    static HELD_PERMIT: Cell<bool> = const { Cell::new(false) };
}

/// A fixed read budget split between the base and head sides.
pub(crate) struct PassReadLimit {
    limits: [usize; 2],
    active: Mutex<[usize; 2]>,
    released: Condvar,
}

impl PassReadLimit {
    /// Reserve read capacity for both sides of a slot.
    pub(crate) fn new(capacity: usize) -> Self {
        let base = capacity / 2;
        let head = capacity - base;
        Self {
            limits: [base.max(1), head.max(1)],
            active: Mutex::new([0; 2]),
            released: Condvar::new(),
        }
    }

    /// Run a slot read with a permit when the slot has a base view.
    /// A nested read uses the permit that the thread already holds.
    pub(crate) fn read<T>(limit: Option<&Self>, side: ReviewSide, read: impl FnOnce() -> T) -> T {
        match limit {
            Some(limit) => limit.read_with_wait(side, read, || {}),
            None => read(),
        }
    }

    fn read_with_wait<T>(
        &self,
        side: ReviewSide,
        read: impl FnOnce() -> T,
        mut before_wait: impl FnMut(),
    ) -> T {
        if HELD_PERMIT.get() {
            return read();
        }
        let index = usize::from(side == ReviewSide::After);
        let _permit = {
            let mut active = self
                .active
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            while active[index] >= self.limits[index] {
                before_wait();
                active = self
                    .released
                    .wait(active)
                    .unwrap_or_else(|error| error.into_inner());
            }
            active[index] += 1;
            HELD_PERMIT.set(true);
            Permit { limit: self, index }
        };
        read()
    }
}

struct Permit<'a> {
    limit: &'a PassReadLimit,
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
        HELD_PERMIT.set(false);
        self.limit.released.notify_all();
    }
}

#[cfg(test)]
#[path = "_tests_/pass_read_limit_tests.rs"]
mod pass_read_limit_tests;
