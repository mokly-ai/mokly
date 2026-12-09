//! Wake the command pumps of the runner channels held by this replica.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use mkc_live_interface::relay::{InboundEvent, LiveRelay};
use tokio::sync::Notify;
use tokio::sync::broadcast::error::RecvError;
use uuid::Uuid;

/// The registered command pumps of one replica.
#[derive(Default)]
pub struct RunnerWakes {
    pumps: Mutex<HashMap<Uuid, Arc<Notify>>>,
}

impl RunnerWakes {
    /// Schedule a queue read for this sandbox if its pump is registered here.
    pub fn wake(&self, sandbox: Uuid) {
        if let Some(pump) = self.pumps().get(&sandbox) {
            pump.notify_one();
        }
    }

    /// Schedule a queue read for each pump registered here.
    pub fn wake_all(&self) {
        for pump in self.pumps().values() {
            pump.notify_one();
        }
    }

    /// Follow runner command notices until the relay closes.
    pub async fn dispatch(&self, relay: &dyn LiveRelay) {
        let mut events = relay.subscribe();
        let mut ready = relay.readiness();
        let mut watching_ready = !*ready.borrow_and_update();
        if !watching_ready {
            self.wake_all();
        }
        loop {
            tokio::select! {
                result = events.recv() => match result {
                    Ok(InboundEvent::RunnerCommand { sandbox }) => self.wake(sandbox),
                    Ok(InboundEvent::Gap) | Err(RecvError::Lagged(_)) => self.wake_all(),
                    Err(RecvError::Closed) => return,
                    Ok(InboundEvent::Notice(_) | InboundEvent::Relay(_)) => {}
                },
                result = ready.changed(), if watching_ready => {
                    if result.is_err() {
                        watching_ready = false;
                    } else if *ready.borrow_and_update() {
                        self.wake_all();
                        watching_ready = false;
                    }
                }
            }
        }
    }

    pub(super) fn register(self: &Arc<Self>, sandbox: Uuid) -> Registration {
        let notify = Arc::new(Notify::new());
        self.pumps().insert(sandbox, notify.clone());
        Registration {
            wakes: self.clone(),
            sandbox,
            notify,
        }
    }

    fn pumps(&self) -> MutexGuard<'_, HashMap<Uuid, Arc<Notify>>> {
        self.pumps.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

pub(super) struct Registration {
    wakes: Arc<RunnerWakes>,
    sandbox: Uuid,
    notify: Arc<Notify>,
}

impl Registration {
    pub(super) fn notify(&self) -> &Notify {
        &self.notify
    }
}

impl Drop for Registration {
    /// The notification handle also identifies this registration's generation.
    fn drop(&mut self) {
        let mut pumps = self.wakes.pumps();
        if pumps
            .get(&self.sandbox)
            .is_some_and(|current| Arc::ptr_eq(current, &self.notify))
        {
            pumps.remove(&self.sandbox);
        }
    }
}

#[cfg(test)]
#[path = "_tests_/wakes_tests.rs"]
mod tests;
