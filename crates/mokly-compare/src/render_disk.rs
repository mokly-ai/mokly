//! Render segments share common durable raw publication and repair access order once.

use std::sync::atomic::Ordering;

use mokly_sidecar::bundle_outcomes::SkipReason;
use mokly_sidecar::bundle_store::RecordToken;
use sha2::{Digest, Sha256};

use crate::bundle_cache_maintenance::StripeGuards;
use crate::bundle_cache_types::{Mutation, RawRead, entries_path};
use crate::cache::DiskCache;
use crate::cache_types::{Kind, legacy_render_namespace};
use crate::error::Result;
use crate::render_store::{RenderDisk, SegmentCache};

impl SegmentCache for RenderDisk {
    fn entries(&self) -> Result<Option<Vec<String>>> {
        if !self.prepare()? {
            return Ok(None);
        }
        Ok(self
            .initial
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clone())
    }
    fn read(&self, key: &str) -> Result<RawRead> {
        if !self.prepare()? {
            return Ok(RawRead::Contended);
        }
        let read = self
            .cache
            .raw_read(key, Kind::Renders, self.capacity, true)?;
        match (read, &self.leases) {
            (RawRead::Entry(mut entry), Some(leases)) => {
                match leases.hold(&self.cache, key, entry.token) {
                    Ok(true) => Ok(RawRead::Entry(entry)),
                    Ok(false) => Ok(RawRead::Contended),
                    Err(error) => {
                        entry.maintenance.get_or_insert(error);
                        Ok(RawRead::Entry(entry))
                    }
                }
            }
            (read, _) => Ok(read),
        }
    }
    fn inspect(&self, key: &str) -> Result<RawRead> {
        if !self.prepare()? {
            return Ok(RawRead::Contended);
        }
        self.cache
            .raw_read(key, Kind::Renders, self.capacity, false)
    }
    fn replace(&self, key: &str, bytes: &[u8]) -> Result<Mutation> {
        if !self.prepare()? {
            return Ok(Mutation::Skipped(SkipReason::Contended));
        }
        self.cache.raw_replace(
            key,
            bytes,
            Sha256::digest(bytes).into(),
            Kind::Renders,
            self.capacity,
            self.leases.as_ref(),
        )
    }
    fn retained_publication(&self, key: &str) -> Option<RecordToken> {
        self.leases.as_ref()?.publication(key)
    }
    fn invalidate(&self, key: &str, token: Option<RecordToken>) -> Result<Mutation> {
        if !self.prepare()? {
            return Ok(Mutation::Skipped(SkipReason::Contended));
        }
        if let Some(leases) = &self.leases {
            leases.reject(key, token);
        }
        self.cache
            .raw_invalidate(key, token, Kind::Renders, self.capacity)
    }
    fn release_leases(&self) {
        if let Some(leases) = &self.leases {
            leases.disable();
        }
    }
    fn finish(&self) -> Result<()> {
        if let Some(leases) = &self.leases
            && self.ready.load(Ordering::Acquire)
        {
            leases.release(self.capacity)?;
        }
        Ok(())
    }
}

impl RenderDisk {
    fn prepare(&self) -> Result<bool> {
        if self.ready.load(Ordering::Acquire) {
            return Ok(true);
        }
        let Ok(mut initial) = self.initial.try_lock() else {
            return Ok(false);
        };
        if self.ready.load(Ordering::Acquire) {
            return Ok(true);
        }
        let namespace = self.cache.raw_namespace(&"0".repeat(64), Kind::Renders)?;
        let mut records = {
            let Some(_state) = self
                .cache
                .bundle_lock(&namespace.join("state.lock"), false)?
            else {
                return Ok(false);
            };
            let records = self.cache.trim_render_entries(&namespace, self.capacity)?;
            let floor = records
                .iter()
                .filter_map(|record| record.receipt.as_ref())
                .map(|receipt| receipt.used)
                .max()
                .unwrap_or(0);
            self.cache.storage.render_sequence(&namespace, floor)?;
            records
        };
        let _ = self.cache.clean_legacy_renders();
        records.sort_by_key(|record| record.receipt.as_ref().map_or(0, |receipt| receipt.used));
        *initial = Some(records.into_iter().map(|record| record.key).collect());
        self.ready.store(true, Ordering::Release);
        Ok(true)
    }
}

impl DiskCache {
    /// Retire data from the unversioned layout under the locks it used.
    fn clean_legacy_renders(&self) -> Result<()> {
        let namespace = legacy_render_namespace(&self.root);
        let entries = entries_path(&namespace);
        let stages = namespace.join("staging");
        let trash = namespace.join("trash");
        if !self.storage.directory(&entries)?
            && !self.storage.directory(&stages)?
            && !self.storage.directory(&trash)?
        {
            return Ok(());
        }
        self.storage.prepare(&namespace.join("locks"))?;
        let Some(_state) = self.bundle_lock(&namespace.join("state.lock"), false)? else {
            return Ok(());
        };
        self.storage.prepare(&trash)?;
        let mut guards = StripeGuards::default();
        for directory in [entries, stages] {
            for record in self.storage.bundle_records(&directory, u64::MAX)? {
                if guards.acquire(self, &namespace, Kind::Renders, &record.key)? {
                    self.storage
                        .bundle_retire(&directory.join(record.key), &trash)?;
                }
            }
        }
        self.raw_clean_trash(&namespace, Kind::Renders, u64::MAX)?;
        Ok(())
    }
}

#[cfg(test)]
#[path = "_tests_/render_disk_layout_tests.rs"]
mod render_disk_layout_tests;
