//! Scoped bounds admit calls before the process slot queue.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex, Weak};

use crate::error::{Error, Result};
use crate::pool::{Pool, RootCallBound};
use crate::pool_cleanup;
use crate::pool_state::State;

/// Count every in-flight exchange so a newly installed bound sees existing calls.
#[derive(Default)]
pub(super) struct RootCalls {
    active: BTreeMap<PathBuf, usize>,
    waiting: usize,
    bounds: BTreeMap<u64, usize>,
    next_bound: u64,
}

impl RootCalls {
    fn full(&self, root: &Path) -> bool {
        self.bounds
            .values()
            .min()
            .is_some_and(|limit| self.active.get(root).copied().unwrap_or(0) >= *limit)
    }
}

impl Pool {
    /// Add one independently owned bound without replacing another live guard.
    pub(super) fn install_root_bound(&self, limit: usize) -> Box<dyn RootCallBound> {
        let id = {
            let mut state = self.lock();
            let calls = &mut state.root_calls;
            let id = calls.next_bound;
            calls.next_bound += 1;
            calls.bounds.insert(id, limit.max(1));
            id
        };
        Box::new(Bound {
            state: Arc::downgrade(&self.state),
            ready: Arc::downgrade(&self.ready),
            id,
        })
    }

    /// Count the whole exchange, including calls that began before a bound was installed.
    /// Only a call that must wait announces itself, so unbounded calls wake no other waiter.
    pub(super) fn admit_root_call(&self, root: &Path) -> Result<Admission<'_>> {
        let mut state = self.lock();
        if !state.stopped && state.root_calls.full(root) {
            state.root_calls.waiting += 1;
            self.ready.notify_all();
            while !state.stopped && state.root_calls.full(root) {
                state = self
                    .ready
                    .wait(state)
                    .unwrap_or_else(|error| error.into_inner());
            }
            state.root_calls.waiting -= 1;
        }
        if state.stopped {
            return Err(Error::Cancelled);
        }
        *state.root_calls.active.entry(root.into()).or_default() += 1;
        Ok(Admission {
            pool: self,
            root: root.into(),
        })
    }
}

/// Each guard owns only its bound, so guards can end in any order.
struct Bound {
    state: Weak<Mutex<State>>,
    ready: Weak<Condvar>,
    id: u64,
}

impl RootCallBound for Bound {}

impl Drop for Bound {
    fn drop(&mut self) {
        if let Some(state) = self.state.upgrade() {
            let mut state = pool_cleanup::lock(&state);
            state.root_calls.bounds.remove(&self.id);
            if let Some(ready) = self.ready.upgrade() {
                ready.notify_all();
            }
        }
    }
}

/// Release root admission on success, error, and unwinding.
pub(super) struct Admission<'a> {
    pool: &'a Pool,
    root: PathBuf,
}

impl Drop for Admission<'_> {
    fn drop(&mut self) {
        let mut state = self.pool.lock();
        if let Some(active) = state.root_calls.active.get_mut(&self.root) {
            *active -= 1;
            if *active == 0 {
                state.root_calls.active.remove(&self.root);
            }
        }
        if state.root_calls.waiting > 0 {
            self.pool.ready.notify_all();
        }
    }
}

#[cfg(test)]
#[path = "_tests_/root_bound/mod.rs"]
mod root_bound_tests;
