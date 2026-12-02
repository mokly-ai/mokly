//! Command leases keep complete segments independent of short-lived IO stripes.

use std::collections::BTreeMap;
use std::mem;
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
    entries: Mutex<BTreeMap<String, HeldSegment>>,
    cleanup: Arc<DiskCache>,
}

struct HeldSegment {
    _lock: Box<dyn FileLock>,
    publication: RecordToken,
}

impl RenderLeases {
    pub(crate) fn new(cleanup: Arc<DiskCache>) -> Self {
        Self {
            entries: Mutex::new(BTreeMap::new()),
            cleanup,
        }
    }

    pub(crate) fn hold(&self, cache: &DiskCache, key: &str, token: RecordToken) -> Result<bool> {
        if self.publication(key) == Some(token) {
            return Ok(true);
        }
        let namespace = cache.root.join(Kind::Renders.directory());
        let Some(lease) = cache.bundle_lock(&lock_path(&namespace, key), true)? else {
            return Ok(false);
        };
        self.retain(key, token, lease);
        Ok(true)
    }

    pub(crate) fn publication(&self, key: &str) -> Option<RecordToken> {
        self.entries
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .get(key)
            .map(|entry| entry.publication)
    }

    pub(crate) fn retain(&self, key: &str, publication: RecordToken, lock: Box<dyn FileLock>) {
        let _previous = self
            .entries
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .insert(
                key.to_owned(),
                HeldSegment {
                    _lock: lock,
                    publication,
                },
            );
    }

    pub(crate) fn reject(&self, key: &str) {
        let _lease = self
            .entries
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .remove(key);
    }

    pub(crate) fn release(&self, capacity: u64) -> Result<()> {
        {
            let _leases = mem::take(
                &mut *self
                    .entries
                    .lock()
                    .unwrap_or_else(|error| error.into_inner()),
            );
        }
        if !self
            .cleanup
            .storage
            .directory(&self.cleanup.root.join(Kind::Renders.directory()))?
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
