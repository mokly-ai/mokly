//! Bounded stripe ownership and room reservation before bundle payload IO.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_platform::locks::FileLock;
use mokly_sidecar::bundle_outcomes::SkipReason;

use crate::bundle_cache_types::{BundleReceipt, BundleRecord};
use crate::cache::DiskCache;
use crate::cache_lock::entry_lock_path;
use crate::cache_types::Kind;
use crate::error::Result;
use crate::render_leases;

/// Each stripe is attempted once, including eviction and stale-stage cleanup.
#[derive(Default)]
pub(crate) struct StripeGuards {
    attempted: BTreeMap<PathBuf, bool>,
    held: Vec<Box<dyn FileLock>>,
}

impl StripeGuards {
    pub(crate) fn new(active: PathBuf) -> Self {
        Self {
            attempted: BTreeMap::from([(active, true)]),
            held: vec![],
        }
    }

    pub(crate) fn acquire(
        &mut self,
        cache: &DiskCache,
        namespace: &Path,
        kind: Kind,
        key: &str,
    ) -> Result<bool> {
        let path = entry_lock_path(namespace, kind, key);
        if let Some(acquired) = self.attempted.get(&path) {
            return Ok(*acquired);
        }
        let guard = cache.bundle_lock(&path, false)?;
        let acquired = guard.is_some();
        self.attempted.insert(path, acquired);
        if let Some(guard) = guard {
            self.held.push(guard);
        }
        Ok(acquired)
    }
}

pub(crate) enum Reservation {
    Ready(BundleReceipt),
    Skipped(SkipReason),
}

pub(crate) struct ReservationBudget {
    pub(crate) kind: Kind,
    pub(crate) capacity: u64,
    pub(crate) allow_held_overage: bool,
}

impl DiskCache {
    fn raw_records(
        &self,
        directory: &Path,
        kind: Kind,
        capacity: u64,
    ) -> Result<Vec<BundleRecord>> {
        let limit = if kind == Kind::Renders {
            u64::MAX
        } else {
            capacity
        };
        self.storage.bundle_records(directory, limit)
    }

    pub(crate) fn raw_clean_trash(
        &self,
        namespace: &Path,
        kind: Kind,
        capacity: u64,
    ) -> Result<bool> {
        let mut cleaned = true;
        for record in self.raw_records(&namespace.join("trash"), kind, capacity)? {
            self.check()?;
            if kind != Kind::Renders && record.bytes > capacity {
                cleaned = false;
            } else {
                self.storage
                    .remove(&namespace.join("trash").join(record.key))?;
            }
        }
        Ok(cleaned)
    }

    fn raw_clean_stages(
        &self,
        namespace: &Path,
        budget: &ReservationBudget,
        guards: &mut StripeGuards,
    ) -> Result<()> {
        let ReservationBudget { kind, capacity, .. } = *budget;
        let staging = namespace.join("staging");
        let trash = namespace.join("trash");
        for record in self.raw_records(&staging, kind, capacity)? {
            if guards.acquire(self, namespace, kind, &record.key)? {
                self.storage
                    .bundle_retire(&staging.join(record.key), &trash)?;
            }
        }
        Ok(())
    }

    fn raw_staged_bytes(&self, namespace: &Path, kind: Kind, capacity: u64) -> Result<u64> {
        let stages = self.raw_records(&namespace.join("staging"), kind, capacity)?;
        Ok(stages.iter().fold(0, |total, record| {
            total.saturating_add(if record.receipt.is_some() {
                record.bytes
            } else {
                capacity
            })
        }))
    }

    pub(crate) fn raw_retire_entry(&self, namespace: &Path, kind: Kind, key: &str) -> Result<bool> {
        let _lease = if kind == Kind::Renders {
            let Some(lease) = self.bundle_lock(&render_leases::lock_path(namespace, key), false)?
            else {
                return Ok(false);
            };
            Some(lease)
        } else {
            None
        };
        self.storage.bundle_retire(
            &namespace.join("entries").join(key),
            &namespace.join("trash"),
        )?;
        Ok(true)
    }

    fn raw_evict(
        &self,
        namespace: &Path,
        budget: &ReservationBudget,
        guards: &mut StripeGuards,
        entries: &mut Vec<BundleRecord>,
        reserved: u64,
    ) -> Result<bool> {
        let ReservationBudget {
            kind,
            capacity,
            allow_held_overage,
        } = *budget;
        let mut total = entries
            .iter()
            .fold(reserved, |sum, record| sum.saturating_add(record.bytes));
        let mut protected = 0u64;
        let mut removed = BTreeSet::new();
        entries.sort_by(|left, right| {
            (
                left.receipt.as_ref().map_or(0, |receipt| receipt.used),
                &left.key,
            )
                .cmp(&(
                    right.receipt.as_ref().map_or(0, |receipt| receipt.used),
                    &right.key,
                ))
        });
        for record in entries.iter() {
            if total <= capacity {
                break;
            }
            if !guards.acquire(self, namespace, kind, &record.key)? {
                continue;
            }
            if self.raw_retire_entry(namespace, kind, &record.key)? {
                if !self.raw_clean_trash(namespace, kind, capacity)? {
                    return Ok(false);
                }
                total = total.saturating_sub(record.bytes);
                removed.insert(record.key.clone());
            } else {
                protected = protected.saturating_add(record.bytes);
            }
        }
        entries.retain(|record| !removed.contains(&record.key));
        Ok(
            total <= capacity
                || (allow_held_overage && total.saturating_sub(protected) <= capacity),
        )
    }

    pub(crate) fn trim_render_entries(
        &self,
        namespace: &Path,
        capacity: u64,
    ) -> Result<Vec<BundleRecord>> {
        let kind = Kind::Renders;
        let budget = ReservationBudget {
            kind,
            capacity,
            allow_held_overage: false,
        };
        let mut guards = StripeGuards::default();
        self.raw_clean_stages(namespace, &budget, &mut guards)?;
        self.raw_clean_trash(namespace, kind, capacity)?;
        let staged = self.raw_staged_bytes(namespace, kind, capacity)?;
        let mut entries = self.raw_records(&namespace.join("entries"), kind, capacity)?;
        self.raw_evict(namespace, &budget, &mut guards, &mut entries, staged)?;
        Ok(entries)
    }

    pub(crate) fn raw_reserve(
        &self,
        namespace: &Path,
        key: &str,
        needed: u64,
        runtime_digest: [u8; 32],
        budget: ReservationBudget,
    ) -> Result<Reservation> {
        let ReservationBudget { kind, capacity, .. } = budget;
        let mut guards = StripeGuards::new(entry_lock_path(namespace, kind, key));
        self.raw_clean_stages(namespace, &budget, &mut guards)?;
        if !self.raw_clean_trash(namespace, kind, capacity)? {
            return Ok(Reservation::Skipped(SkipReason::Capacity));
        }
        let Some(used) = self.raw_next_used(namespace, kind, capacity)? else {
            return Ok(Reservation::Skipped(SkipReason::SequenceExhausted));
        };
        let mut entries = self.raw_records(&namespace.join("entries"), kind, capacity)?;
        if kind != Kind::Renders && entries.iter().any(|record| record.bytes > capacity) {
            return Ok(Reservation::Skipped(SkipReason::Capacity));
        }
        if entries.iter().any(|record| record.key == key) {
            if !self.raw_retire_entry(namespace, kind, key)? {
                return Ok(Reservation::Skipped(SkipReason::Contended));
            }
            if !self.raw_clean_trash(namespace, kind, capacity)? {
                return Ok(Reservation::Skipped(SkipReason::Capacity));
            }
            entries.retain(|record| record.key != key);
        }
        let staged = self.raw_staged_bytes(namespace, kind, capacity)?;
        if !self.raw_evict(
            namespace,
            &budget,
            &mut guards,
            &mut entries,
            needed.saturating_add(staged),
        )? {
            return Ok(Reservation::Skipped(SkipReason::Capacity));
        }
        let receipt = BundleReceipt {
            bytes: needed,
            used,
            publication: self.storage.bundle_nonce()?,
            runtime_digest,
        };
        let stage = namespace.join("staging").join(key);
        self.storage.prepare(&stage)?;
        self.storage.bundle_receipt(&stage, &receipt, true)?;
        Ok(Reservation::Ready(receipt))
    }
}
