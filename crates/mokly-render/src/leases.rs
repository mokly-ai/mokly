//! Graph-owned sidecar lifetimes release state after the final request finishes.

use std::collections::BTreeMap;
use std::fmt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex, Weak};

use mokly_catalogue::render_sources::GenerationLease;
use mokly_sidecar::pool::SidecarPool;
use mokly_sidecar::postcss_preparation::PostcssPreparation;
use mokly_sidecar::preload_key::PreloadKey;

use crate::bundle::BundleState;
use crate::side::SideInputs;
use crate::stylesheet_compiler::StylesheetPreparation;

/// Own the sidecar epoch from the moment a bundle request returns it.
pub(crate) struct BundleEpoch {
    /// Sidecar generation ID.
    pub(crate) id: String,
    /// Epoch assigned by the pool to this bundle result.
    pub(crate) number: u64,
    /// Pool that owns this epoch.
    pub(crate) pool: Arc<dyn SidecarPool>,
}

impl Drop for BundleEpoch {
    fn drop(&mut self) {
        self.pool.release_generation(&self.id, self.number);
    }
}

/// The lifetime and installed class maps shared by all states of one generation.
pub(crate) struct BundleLease {
    /// Epoch that keeps this generation alive.
    pub(crate) epoch: BundleEpoch,
    /// Fingerprint of the table installed before evaluation.
    pub(crate) class_maps_digest: String,
}

impl BundleLease {
    /// Sidecar generation ID.
    pub(crate) fn id(&self) -> &str {
        &self.epoch.id
    }
}

/// Weak lookup for installed tables of generations held by catalogues.
#[derive(Default)]
pub(crate) struct BundleLeases(Mutex<BTreeMap<String, Weak<BundleLease>>>);

impl BundleLeases {
    /// Hold the live leases while a bundle request can acquire another epoch for them.
    pub(crate) fn live(&self) -> BTreeMap<String, Arc<BundleLease>> {
        self.0
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .iter()
            .filter_map(|(id, lease)| Some((id.clone(), lease.upgrade()?)))
            .collect()
    }

    /// Register a new lease after its class maps have been installed.
    pub(crate) fn remember(&self, lease: BundleLease) -> Arc<BundleLease> {
        let lease = Arc::new(lease);
        let mut leases = self.0.lock().unwrap_or_else(|error| error.into_inner());
        leases.retain(|_, value| value.strong_count() > 0);
        leases.insert(lease.id().to_owned(), Arc::downgrade(&lease));
        lease
    }
}

pub(crate) struct ContextLease {
    pub(crate) id: String,
    /// Effective stylesheet settings identify configuration independently of context ids.
    pub(crate) configuration: String,
    pub(crate) pool: Arc<dyn SidecarPool>,
    pub(crate) released: Sender<String>,
    pub(crate) used: AtomicBool,
    /// The attempt has reserved its one preparation.
    pub(crate) prepared: AtomicBool,
    active: AtomicBool,
}

impl ContextLease {
    /// Create one inactive context with explicit effective configuration identity.
    pub(crate) fn new(
        id: String,
        configuration: String,
        pool: Arc<dyn SidecarPool>,
        released: Sender<String>,
    ) -> Self {
        Self {
            id,
            configuration,
            pool,
            released,
            used: AtomicBool::new(false),
            prepared: AtomicBool::new(false),
            active: AtomicBool::new(false),
        }
    }

    /// A real stylesheet request starts or resumes this context's child lifetime.
    pub(crate) fn begin_use(&self) {
        self.active.store(true, Ordering::Relaxed);
        self.used.store(true, Ordering::Relaxed);
    }

    /// End a context that no later compilation can reach.
    pub(crate) fn retire(&self) {
        self.release();
    }

    /// A used child that has not ended still needs this lease's consumer state.
    pub(crate) fn used_live(&self) -> bool {
        self.used.load(Ordering::Relaxed) && self.active.load(Ordering::Relaxed)
    }

    /// Reserve the attempt's only preparation before its first real stylesheet request. It
    /// names each distinct module of `modules` once, in order, and there is none without a
    /// module.
    pub(crate) fn prepare<'a>(
        &self,
        modules: impl IntoIterator<Item = &'a String>,
    ) -> Option<PostcssPreparation> {
        let mut distinct: Vec<String> = Vec::new();
        for module in modules {
            if !distinct.contains(module) {
                distinct.push(module.clone());
            }
        }
        if distinct.is_empty()
            || self.used.load(Ordering::Relaxed)
            || self.prepared.swap(true, Ordering::Relaxed)
        {
            return None;
        }
        self.active.store(true, Ordering::Relaxed);
        Some(PostcssPreparation {
            context: self.id.clone(),
            modules: distinct,
        })
    }

    /// Unused preparation ends with its attempt, while later lazy CSS can start again.
    pub(crate) fn finish_preparation(&self) {
        if self.prepared.swap(false, Ordering::Relaxed) && !self.used.load(Ordering::Relaxed) {
            self.release();
        }
    }

    fn release(&self) {
        if self.active.swap(false, Ordering::Relaxed) {
            let _ = self.released.send(self.id.clone());
            self.pool.release_context(&self.id);
        }
    }
}

impl Drop for ContextLease {
    fn drop(&mut self) {
        self.release();
    }
}

pub(crate) struct PreparedLease {
    pub(crate) bundle: Arc<BundleState>,
    pub(crate) side: SideInputs,
    pub(crate) compiler: Arc<dyn StylesheetPreparation>,
    /// Context ownership through description and complete graph preparation.
    pub(crate) context: Option<Arc<ContextLease>>,
    /// The modules of `NODE_OPTIONS` that the keys of the generation hold.
    pub(crate) preloads: Option<PreloadKey>,
}

/// Keep an unused preparation alive through every configured and imported graph stylesheet.
pub(crate) struct FinishPreparation(pub(crate) Option<Arc<ContextLease>>);

impl Drop for FinishPreparation {
    fn drop(&mut self) {
        if let Some(context) = &self.0 {
            context.finish_preparation();
        }
    }
}

impl fmt::Debug for PreparedLease {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("PreparedLease")
            .field("generation", &self.bundle.lease.id())
            .finish_non_exhaustive()
    }
}

impl GenerationLease for PreparedLease {}

#[cfg(test)]
#[path = "_tests_/lease_drop_tests.rs"]
mod lease_drop_tests;

#[cfg(test)]
#[path = "_tests_/context_retirement_tests.rs"]
mod context_retirement_tests;
