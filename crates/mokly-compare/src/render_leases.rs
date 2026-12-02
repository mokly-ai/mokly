//! Command leases keep complete segments independent of short-lived IO stripes.

use std::collections::BTreeMap;
use std::collections::btree_map::Entry;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_platform::locks::FileLock;
use mokly_sidecar::bundle_store::RecordToken;

use crate::cache::DiskCache;
use crate::cache_lock::stripe;
use crate::cache_types::Kind;
use crate::error::Result;

/// Command leases use a separate set of stripes from entry reads and writes.
pub(crate) fn lock_path(namespace: &Path, key: &str) -> PathBuf {
    namespace
        .join("locks")
        .join(format!("lease-{}.lock", stripe(key)))
}

pub(crate) struct RenderLeases {
    table: LeaseTable,
    cache: Arc<DiskCache>,
    cleanup: Arc<DiskCache>,
}

struct LeaseTable(Mutex<Option<BTreeMap<String, HeldStripe>>>);

struct HeldStripe {
    _lock: Box<dyn FileLock>,
    publications: BTreeMap<String, RecordToken>,
}

enum ExistingLease {
    Held,
    Vacant,
    Disabled,
}

impl LeaseTable {
    fn record_existing(&self, stripe: &str, key: &str, token: RecordToken) -> ExistingLease {
        let mut state = self.0.lock().unwrap_or_else(|error| error.into_inner());
        let Some(stripes) = state.as_mut() else {
            return ExistingLease::Disabled;
        };
        let Some(held) = stripes.get_mut(stripe) else {
            return ExistingLease::Vacant;
        };
        held.publications.insert(key.to_owned(), token);
        ExistingLease::Held
    }

    fn install(
        &self,
        stripe: String,
        key: &str,
        token: RecordToken,
        lease: Box<dyn FileLock>,
    ) -> (bool, Option<Box<dyn FileLock>>) {
        let mut state = self.0.lock().unwrap_or_else(|error| error.into_inner());
        let Some(stripes) = state.as_mut() else {
            return (false, Some(lease));
        };
        let (held, unused) = match stripes.entry(stripe) {
            Entry::Occupied(held) => (held.into_mut(), Some(lease)),
            Entry::Vacant(slot) => (
                slot.insert(HeldStripe {
                    _lock: lease,
                    publications: BTreeMap::new(),
                }),
                None,
            ),
        };
        held.publications.insert(key.to_owned(), token);
        (true, unused)
    }

    fn publication(&self, key: &str) -> Option<RecordToken> {
        self.0
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .as_ref()?
            .get(&stripe(key))?
            .publications
            .get(key)
            .copied()
    }

    fn reject(&self, key: &str, token: RecordToken) -> Option<HeldStripe> {
        let mut state = self.0.lock().unwrap_or_else(|error| error.into_inner());
        let stripes = state.as_mut()?;
        if let Entry::Occupied(mut held) = stripes.entry(stripe(key))
            && held.get().publications.get(key) == Some(&token)
        {
            held.get_mut().publications.remove(key);
            if held.get().publications.is_empty() {
                return Some(held.remove());
            }
        }
        None
    }

    fn disable(&self) -> Option<BTreeMap<String, HeldStripe>> {
        self.0
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take()
    }
}

impl RenderLeases {
    pub(crate) fn new(cache: Arc<DiskCache>, cleanup: Arc<DiskCache>) -> Self {
        Self {
            table: LeaseTable(Mutex::new(Some(BTreeMap::new()))),
            cache,
            cleanup,
        }
    }

    /// Record the publication and hold its stripe until rejection or release.
    pub(crate) fn hold(&self, key: &str, token: RecordToken) -> Result<bool> {
        let stripe = stripe(key);
        match self.table.record_existing(&stripe, key, token) {
            ExistingLease::Held => return Ok(true),
            ExistingLease::Disabled => return Ok(false),
            ExistingLease::Vacant => {}
        }
        let namespace = Kind::Renders.namespace(&self.cache.root);
        let Some(lease) = self.cache.bundle_lock(&lock_path(&namespace, key), true)? else {
            return Ok(false);
        };
        let (held, _unused) = self.table.install(stripe, key, token, lease);
        Ok(held)
    }

    /// Return the token of the segment this command holds.
    pub(crate) fn publication(&self, key: &str) -> Option<RecordToken> {
        self.table.publication(key)
    }

    /// Release the stripe when its last matching publication is rejected.
    pub(crate) fn reject(&self, key: &str, token: Option<RecordToken>) {
        let _released = token.and_then(|token| self.table.reject(key, token));
    }

    /// Release every stripe and prevent new holds for the rest of the command.
    pub(crate) fn disable(&self) {
        let _leases = self.table.disable();
    }

    pub(crate) fn release(&self, capacity: u64) -> Result<()> {
        self.disable();
        if !self
            .cleanup
            .storage
            .directory(&Kind::Renders.namespace(&self.cleanup.root))?
        {
            return Ok(());
        }
        let namespace = self.cleanup.raw_namespace(&"0".repeat(64), Kind::Renders)?;
        if let Some(_state) = self
            .cleanup
            .bundle_lock(&namespace.join("state.lock"), false)?
        {
            self.cleanup.trim_render_entries(&namespace, capacity)?;
        }
        Ok(())
    }
}
