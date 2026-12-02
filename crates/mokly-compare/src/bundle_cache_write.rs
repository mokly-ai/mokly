//! Reservation, durable staging, and atomic nonblocking bundle replacement.

use mokly_sidecar::bundle_outcomes::SkipReason;

use crate::bundle_cache_maintenance::{Reservation, ReservationBudget};
use crate::bundle_cache_types::{CAPACITY, Mutation, RECEIPT_BYTES, data_path, entries_path};
use crate::cache::DiskCache;
use crate::cache_lock::entry_lock_path;
use crate::cache_types::Kind;
use crate::error::Result;
use crate::render_leases::RenderLeases;

impl DiskCache {
    pub(crate) fn bundle_replace(
        &self,
        key: &str,
        bytes: &[u8],
        runtime_digest: [u8; 32],
    ) -> Result<Mutation> {
        self.raw_replace(key, bytes, runtime_digest, Kind::Bundles, CAPACITY, None)
    }

    pub(crate) fn raw_replace(
        &self,
        key: &str,
        bytes: &[u8],
        runtime_digest: [u8; 32],
        kind: Kind,
        capacity: u64,
        leases: Option<&RenderLeases>,
    ) -> Result<Mutation> {
        self.check()?;
        let needed = (bytes.len() as u64).saturating_add(RECEIPT_BYTES);
        if needed > capacity {
            return Ok(Mutation::Skipped(SkipReason::Capacity));
        }
        let namespace = self.raw_namespace(key, kind)?;
        let Some(_entry) = self.bundle_lock(&entry_lock_path(&namespace, kind, key), false)? else {
            return Ok(Mutation::Skipped(SkipReason::Contended));
        };
        let mut receipt = {
            let Some(_state) = self.bundle_lock(&namespace.join("state.lock"), false)? else {
                return Ok(Mutation::Skipped(SkipReason::Contended));
            };
            let budget = ReservationBudget {
                kind,
                capacity,
                allow_held_overage: leases.is_some(),
            };
            match self.raw_reserve(&namespace, key, needed, runtime_digest, budget)? {
                Reservation::Ready(receipt) => receipt,
                Reservation::Skipped(reason) => return Ok(Mutation::Skipped(reason)),
            }
        };
        let stage = namespace.join("staging").join(key);
        let result = (|| {
            if let Some(leases) = leases
                && !leases.hold(self, key, receipt.publication)?
            {
                return Ok(Mutation::Skipped(SkipReason::Contended));
            }
            self.storage.prepare(&stage.join("data"))?;
            self.storage.write(&data_path(&stage), bytes)?;
            self.storage.synchronize(&stage.join("data"))?;
            let Some(_state) = self.bundle_lock(&namespace.join("state.lock"), false)? else {
                return Ok(Mutation::Skipped(SkipReason::Contended));
            };
            let Some(used) = self.raw_next_used(&namespace, kind, capacity)? else {
                return Ok(Mutation::Skipped(SkipReason::SequenceExhausted));
            };
            receipt.used = used;
            self.storage.bundle_receipt(&stage, &receipt, true)?;
            self.check()?;
            self.storage
                .publish(&stage, &entries_path(&namespace).join(key))?;
            Ok(Mutation::Written)
        })();
        if !matches!(result, Ok(Mutation::Written)) {
            if let Some(leases) = leases {
                leases.reject(key, Some(receipt.publication));
            }
            self.storage.remove(&stage)?;
        }
        result
    }
}
