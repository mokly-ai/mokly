//! The settled usage of a view, which a rebuild can share between two generations, and
//! the newest render result of the view in one generation.

use std::sync::{Arc, Mutex, MutexGuard};

use mokly_model::build_state::BuildDiagnostic;
use mokly_model::usage::CatalogueUsage;

/// The render state of one declared document in its generation.
#[derive(Clone, Debug, PartialEq)]
pub enum RenderState {
    /// No render of the document has ended.
    Pending,
    /// The newest render of the document passed the checks for delivery.
    Rendered,
    /// The newest render or its delivery check failed, with the errors that
    /// the command's reporter prints for it.
    Failed(Arc<[BuildDiagnostic]>),
}

/// A view's render gate and settled usage. With a host origin, a rebuild that reuses
/// the usage of a view shares this record, so a probe verdict of either generation
/// reaches both. It holds no render service, so a shared record keeps no replaced
/// generation in memory.
#[derive(Default)]
pub struct RenderRecord {
    pub(crate) gate: Mutex<()>,
    settled: Mutex<Option<SettledUsage>>,
}

#[derive(Clone)]
pub(crate) struct SettledUsage {
    pub(crate) value: Arc<CatalogueUsage>,
    pub(crate) source: UsageSource,
}

/// The render that settled the usage. A refusal keeps its errors here, so the build
/// state of each generation that shares the record can list them.
#[derive(Clone)]
pub(crate) enum UsageSource {
    First,
    ProbeRefusal(Arc<[BuildDiagnostic]>),
    ProbeRecovery,
}

impl SettledUsage {
    pub(crate) fn is_probe_verdict(&self) -> bool {
        !matches!(self.source, UsageSource::First)
    }

    pub(crate) fn refused(&self) -> bool {
        matches!(self.source, UsageSource::ProbeRefusal(_))
    }
}

impl RenderRecord {
    fn settled(&self) -> MutexGuard<'_, Option<SettledUsage>> {
        self.settled
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    /// Whether a replacement can reuse the usage of this view.
    pub(crate) fn ready(&self) -> bool {
        self.settled()
            .as_ref()
            .is_some_and(|usage| matches!(*usage.value, CatalogueUsage::Ready { .. }))
    }
}

/// One route of a generation. Only `Renders::settle` writes it. Readers can check it
/// while another render runs.
#[derive(Default)]
pub(crate) struct RenderSlot {
    pub(crate) record: Arc<RenderRecord>,
    /// The errors of the newest render, when it failed without a probe refusal. They
    /// stay in this generation, because the page describes renders of one catalogue.
    failure: Mutex<Option<Arc<[BuildDiagnostic]>>>,
}

impl RenderSlot {
    /// Start a route that reuses the usage of a replaced generation.
    pub(crate) fn sharing(record: Arc<RenderRecord>) -> Self {
        Self {
            record,
            failure: Mutex::default(),
        }
    }

    pub(crate) fn lock(&self) -> MutexGuard<'_, ()> {
        self.record
            .gate
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    fn failure(&self) -> MutexGuard<'_, Option<Arc<[BuildDiagnostic]>>> {
        self.failure
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    pub(crate) fn settled(&self) -> Option<SettledUsage> {
        self.record.settled().clone()
    }

    /// Store the usage and the newest result as one step for [`Self::state`].
    pub(crate) fn store(&self, usage: SettledUsage, failure: Option<Arc<[BuildDiagnostic]>>) {
        let mut newest = self.failure();
        *self.record.settled() = Some(usage);
        *newest = failure;
    }

    pub(crate) fn has_usage(&self) -> bool {
        self.record.settled().is_some()
    }

    pub(crate) fn usage(&self) -> Option<CatalogueUsage> {
        let _route = self.lock();
        Some(self.settled()?.value.as_ref().clone())
    }

    pub(crate) fn probe_usage(&self) -> Option<Arc<CatalogueUsage>> {
        self.settled()
            .filter(SettledUsage::is_probe_verdict)
            .map(|usage| usage.value)
    }

    pub(crate) fn probe_refused(&self) -> bool {
        self.settled().is_some_and(|usage| usage.refused())
    }

    pub(crate) fn state(&self) -> RenderState {
        let failure = self.failure();
        if let Some(diagnostics) = failure.as_ref() {
            return RenderState::Failed(diagnostics.clone());
        }
        match self.settled().map(|usage| usage.source) {
            None => RenderState::Pending,
            Some(UsageSource::ProbeRefusal(diagnostics)) => RenderState::Failed(diagnostics),
            Some(UsageSource::First | UsageSource::ProbeRecovery) => RenderState::Rendered,
        }
    }
}
