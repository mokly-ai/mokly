//! Pending probe completions belong to a document backend and wake its publisher.

use std::collections::BTreeSet;
use std::sync::{Arc, Mutex, MutexGuard, OnceLock, Weak};

use tokio::sync::Notify;

use crate::diagnostics::Diagnostics;

/// A document backend's pending probe completions.
#[derive(Default)]
pub struct ProbeCompletions {
    routes: Mutex<BTreeSet<String>>,
    wake: Mutex<Weak<ProbeWake>>,
}

/// The application wake shared by its successive document backends.
#[derive(Default)]
pub struct ProbeWake {
    pub(crate) ready: Notify,
    pub(crate) diagnostics: OnceLock<Weak<dyn Diagnostics>>,
}

impl ProbeCompletions {
    pub(crate) fn attach(&self, wake: &Arc<ProbeWake>) {
        *self.wake.lock().unwrap_or_else(|error| error.into_inner()) = Arc::downgrade(wake);
        wake.ready.notify_one();
    }

    /// Fence probe record writes and rebuild install with the same short lock.
    pub(crate) fn lock(&self) -> MutexGuard<'_, BTreeSet<String>> {
        self.routes
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    pub(crate) fn record(&self, route: &str, store: impl FnOnce()) {
        {
            let mut routes = self.lock();
            store();
            routes.insert(route.into());
        }
        if let Some(wake) = self.wake() {
            wake.ready.notify_one();
        }
    }

    pub(crate) fn take(&self) -> BTreeSet<String> {
        std::mem::take(&mut *self.lock())
    }

    pub(crate) fn diagnostics(&self) -> Option<Arc<dyn Diagnostics>> {
        self.wake()?.diagnostics.get()?.upgrade()
    }

    fn wake(&self) -> Option<Arc<ProbeWake>> {
        self.wake
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .upgrade()
    }
}
