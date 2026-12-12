//! A store that reports each finished transaction, and can hold the next one
//! after its commit until the test lets it go.

#![allow(clippy::unwrap_used)]

use std::sync::{Arc, Mutex, mpsc};

use mkc_store_interface::error::Result;
use mkc_store_interface::store::{Store, Transaction};
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};

/// The Postgres store of a replica, observed by the test.
pub(super) struct ObservedStore {
    inner: Arc<dyn Store>,
    finished: UnboundedSender<()>,
    hold: Mutex<Option<mpsc::Receiver<()>>>,
}

impl ObservedStore {
    /// Observe `inner`; the receiver gets one message after each transaction.
    pub(super) fn new(inner: Arc<dyn Store>) -> (Arc<Self>, UnboundedReceiver<()>) {
        let (finished, transactions) = unbounded_channel();
        let store = Self {
            inner,
            finished,
            hold: Mutex::new(None),
        };
        (Arc::new(store), transactions)
    }

    /// Hold the next transaction after its commit and its message, until the
    /// returned sender sends.
    pub(super) fn hold_next(&self) -> mpsc::Sender<()> {
        let (release, held) = mpsc::channel();
        *self.hold.lock().unwrap() = Some(held);
        release
    }
}

impl Store for ObservedStore {
    fn transaction(&self, work: &mut dyn Transaction) -> Result<()> {
        let result = self.inner.transaction(work);
        let held = self.hold.lock().unwrap().take();
        self.finished.send(()).ok();
        if let Some(held) = held {
            held.recv().ok();
        }
        result
    }

    fn read(&self, work: &mut dyn Transaction) -> Result<()> {
        self.inner.read(work)
    }

    fn autocommit(&self, work: &mut dyn Transaction) -> Result<()> {
        self.inner.autocommit(work)
    }
}
