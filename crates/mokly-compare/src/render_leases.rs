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
    stripes: Mutex<Option<BTreeMap<String, HeldStripe>>>,
    cleanup: Arc<DiskCache>,
}

struct HeldStripe {
    _lock: Box<dyn FileLock>,
    publications: BTreeMap<String, RecordToken>,
}

impl RenderLeases {
    pub(crate) fn new(cleanup: Arc<DiskCache>) -> Self {
        Self {
            stripes: Mutex::new(Some(BTreeMap::new())),
            cleanup,
        }
    }

    pub(crate) fn hold(&self, cache: &DiskCache, key: &str, token: RecordToken) -> Result<bool> {
        let mut state = self
            .stripes
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let Some(stripes) = state.as_mut() else {
            return Ok(false);
        };
        let held = match stripes.entry(stripe(key)) {
            Entry::Occupied(held) => held.into_mut(),
            Entry::Vacant(slot) => {
                let namespace = Kind::Renders.namespace(&cache.root);
                let Some(lease) = cache.bundle_lock(&lock_path(&namespace, key), true)? else {
                    return Ok(false);
                };
                slot.insert(HeldStripe {
                    _lock: lease,
                    publications: BTreeMap::new(),
                })
            }
        };
        held.publications.insert(key.to_owned(), token);
        Ok(true)
    }

    pub(crate) fn publication(&self, key: &str) -> Option<RecordToken> {
        self.stripes
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .as_ref()?
            .get(&stripe(key))?
            .publications
            .get(key)
            .copied()
    }

    pub(crate) fn reject(&self, key: &str, token: Option<RecordToken>) {
        let mut state = self
            .stripes
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if let Some(stripes) = state.as_mut()
            && let Entry::Occupied(mut held) = stripes.entry(stripe(key))
            && let Some(token) = token
            && held.get().publications.get(key) == Some(&token)
        {
            held.get_mut().publications.remove(key);
            if held.get().publications.is_empty() {
                held.remove();
            }
        }
    }

    /// Release every stripe and prevent new holds for the rest of the command.
    pub(crate) fn disable(&self) {
        let _leases = self
            .stripes
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take();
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
