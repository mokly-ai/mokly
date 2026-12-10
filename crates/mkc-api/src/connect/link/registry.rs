//! Local socket ownership and ordering of claims for the same link.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use mokly_link::host::{HostClose, HostLink};
use tokio::sync;
use tokio_util::task::TaskTracker;
use tokio_util::task::task_tracker::TaskTrackerToken;
use uuid::Uuid;

use super::{HeldLink, UpgradeError};

#[derive(Clone)]
pub(super) struct Entry {
    pub(super) generation: u64,
    pub(super) link: Arc<dyn HostLink>,
    pub(super) held: HeldLink,
    /// Successive entries share this lock until each in-flight claim returns.
    pub(super) claim_gate: Arc<sync::Mutex<()>>,
}

/// Socket ownership and admission for one replica.
pub(super) struct Registry {
    state: Mutex<RegistryState>,
    capacity: usize,
}

#[derive(Default)]
struct RegistryState {
    entries: HashMap<Uuid, Entry>,
    generation: u64,
    shutting_down: bool,
    admitted: usize,
}

/// A slot and its shutdown token. The socket task owns both until it ends.
pub(super) struct Admission {
    registry: Arc<Registry>,
    _token: TaskTrackerToken,
}

impl Drop for Admission {
    fn drop(&mut self) {
        self.registry.lock().admitted -= 1;
    }
}

impl Registry {
    /// Create an empty registry with a fixed socket capacity.
    pub(super) fn new(capacity: usize) -> Self {
        Self {
            state: Mutex::new(RegistryState::default()),
            capacity,
        }
    }

    /// Count the socket and take its shutdown token, unless the replica is stopping or at its cap.
    pub(super) fn admit(self: &Arc<Self>, tasks: &TaskTracker) -> Result<Admission, UpgradeError> {
        let mut state = self.lock();
        if state.shutting_down || state.admitted == self.capacity {
            return Err(UpgradeError::Unavailable);
        }
        state.admitted += 1;
        Ok(Admission {
            registry: self.clone(),
            _token: tasks.token(),
        })
    }

    pub(super) fn insert(&self, held: HeldLink, link: Arc<dyn HostLink>) -> Option<Entry> {
        let (entry, previous) = {
            let mut state = self.lock();
            if state.shutting_down {
                return None;
            }
            state.generation = state.generation.wrapping_add(1);
            let link_id = held.link_id;
            let claim_gate = state.entries.get(&link_id).map_or_else(
                || Arc::new(sync::Mutex::new(())),
                |entry| entry.claim_gate.clone(),
            );
            let entry = Entry {
                generation: state.generation,
                link,
                held,
                claim_gate,
            };
            let previous = state.entries.insert(link_id, entry.clone());
            (entry, previous)
        };
        if let Some(previous) = previous {
            previous.link.close(HostClose::ShuttingDown);
        }
        Some(entry)
    }

    pub(super) fn is_current(&self, entry: &Entry) -> bool {
        let state = self.lock();
        !state.shutting_down && state.matches(entry)
    }

    pub(super) fn remove(&self, entry: &Entry) {
        let mut state = self.lock();
        if state.matches(entry) {
            state.entries.remove(&entry.held.link_id);
        }
    }

    pub(super) fn get(&self, link_id: Uuid) -> Option<Arc<dyn HostLink>> {
        self.lock()
            .entries
            .get(&link_id)
            .map(|entry| entry.link.clone())
    }

    pub(super) fn stop(&self) -> Vec<Arc<dyn HostLink>> {
        let mut state = self.lock();
        state.shutting_down = true;
        state
            .entries
            .values()
            .map(|entry| entry.link.clone())
            .collect()
    }

    fn lock(&self) -> MutexGuard<'_, RegistryState> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl RegistryState {
    fn matches(&self, entry: &Entry) -> bool {
        self.entries
            .get(&entry.held.link_id)
            .is_some_and(|current| current.generation == entry.generation)
    }
}
