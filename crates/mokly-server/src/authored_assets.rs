//! Live authored reads retain validators while responses own their captures.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, Weak};

use tokio::sync;

use crate::authored_file::{AuthoredFile, RecordSlot};
use crate::error::Result;
use crate::public_read::PublicReader;

/// Retain one validator record and a weak gate per reached authored route.
#[derive(Default)]
pub(crate) struct AuthoredAssets(Mutex<BTreeMap<String, Route>>);

#[derive(Default)]
struct Route {
    gate: Weak<sync::Mutex<()>>,
    record: RecordSlot,
}

/// Reservation for a fresh read of a reached authored route.
pub struct AuthoredRequest {
    gate: Arc<sync::Mutex<()>>,
    file: AuthoredFile,
}

impl AuthoredAssets {
    /// Keep the route gate alive only while a request waits or reads.
    pub(crate) fn reserve(&self, path: String, reader: Arc<dyn PublicReader>) -> AuthoredRequest {
        let mut routes = self.0.lock().unwrap_or_else(|error| error.into_inner());
        let route = routes.entry(path.clone()).or_default();
        let gate = route.gate.upgrade().unwrap_or_else(|| {
            let gate = Arc::new(sync::Mutex::new(()));
            route.gate = Arc::downgrade(&gate);
            gate
        });
        AuthoredRequest {
            gate,
            file: AuthoredFile {
                record: route.record.clone(),
                path,
                reader,
            },
        }
    }
}

impl AuthoredRequest {
    /// Hold the route through the blocking `read`, even if its HTTP request is cancelled.
    pub(crate) async fn admit<T>(
        self,
        read: impl FnOnce(AuthoredFile) -> Result<Option<T>> + Send + 'static,
    ) -> impl FnOnce() -> Result<Option<T>> + Send + 'static {
        let guard = self.gate.lock_owned().await;
        move || {
            let _guard = guard;
            read(self.file)
        }
    }
}
