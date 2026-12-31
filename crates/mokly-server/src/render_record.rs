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

/// A view's render gate and settled usage. With a host origin or a live port, a
/// rebuild that reuses usage shares this record and its document verdicts.
#[derive(Default)]
pub struct RenderRecord {
    pub(crate) gate: Mutex<()>,
    saved: Mutex<SavedRender>,
}

#[derive(Default)]
struct SavedRender {
    usage: Option<SettledUsage>,
    story_failed: bool,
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
    fn saved(&self) -> MutexGuard<'_, SavedRender> {
        self.saved.lock().unwrap_or_else(|error| error.into_inner())
    }

    /// The usage that a replacement can reuse, when it is ready.
    pub(crate) fn ready(&self) -> Option<Arc<CatalogueUsage>> {
        let saved = self.saved();
        let usage = &saved.usage.as_ref()?.value;
        matches!(**usage, CatalogueUsage::Ready { .. }).then(|| usage.clone())
    }

    /// Whether this record still gives `usage`. A recovery can store an equal value.
    fn gives(&self, usage: &Arc<CatalogueUsage>) -> bool {
        self.saved()
            .usage
            .as_ref()
            .is_some_and(|settled| Arc::ptr_eq(&settled.value, usage) || *settled.value == **usage)
    }
}

/// A failure without a probe refusal, and the usage value of the record at that time.
/// Each probe verdict stores a new value, so the value orders the failure and a refusal.
struct LocalFailure {
    usage: Arc<CatalogueUsage>,
    diagnostics: Arc<[BuildDiagnostic]>,
}

/// One route of a generation. Only `Renders::settle` writes it. Readers can check it
/// while another render runs.
#[derive(Default)]
pub(crate) struct RenderSlot {
    pub(crate) record: Arc<RenderRecord>,
    /// The usage that this generation took from the replaced one.
    reused: Option<Arc<CatalogueUsage>>,
    /// The newest render of this generation, when it failed without a probe refusal.
    /// The other generation that shares the record never reads it.
    failure: Mutex<Option<LocalFailure>>,
}

impl RenderSlot {
    /// Start a route that reuses the ready usage of a replaced generation.
    pub(crate) fn reusing(record: Arc<RenderRecord>) -> Option<Self> {
        Some(Self {
            reused: Some(record.ready()?),
            record,
            failure: Mutex::default(),
        })
    }

    pub(crate) fn reused(&self) -> Option<Arc<CatalogueUsage>> {
        self.reused.clone()
    }

    /// Whether a probe verdict changed the usage after this generation took it.
    pub(crate) fn reuse_changed(&self) -> bool {
        self.reused
            .as_ref()
            .is_some_and(|usage| !self.record.gives(usage))
    }

    pub(crate) fn lock(&self) -> MutexGuard<'_, ()> {
        self.record
            .gate
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    fn failure(&self) -> MutexGuard<'_, Option<LocalFailure>> {
        self.failure
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    pub(crate) fn settled(&self) -> Option<SettledUsage> {
        self.record.saved().usage.clone()
    }

    pub(crate) fn accepts_live(&self) -> bool {
        let failure = self.failure();
        let saved = self.record.saved();
        failure.is_none()
            && !saved.story_failed
            && !saved.usage.as_ref().is_some_and(SettledUsage::refused)
    }

    /// Store the usage and the newest result as one step for [`Self::state`].
    pub(crate) fn store(
        &self,
        usage: SettledUsage,
        failure: Option<Arc<[BuildDiagnostic]>>,
        story_failed: Option<bool>,
    ) {
        let mut newest = self.failure();
        *newest = failure.map(|diagnostics| LocalFailure {
            usage: usage.value.clone(),
            diagnostics,
        });
        let mut saved = self.record.saved();
        saved.usage = Some(usage);
        if let Some(story_failed) = story_failed {
            saved.story_failed = story_failed;
        }
    }

    pub(crate) fn has_usage(&self) -> bool {
        self.record.saved().usage.is_some()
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

    /// A failure of this generation stays until a render of this generation replaces it.
    /// Only a later refusal of the other generation is newer than that failure.
    pub(crate) fn state(&self) -> RenderState {
        let failure = self.failure();
        let settled = self.settled();
        if let Some(SettledUsage {
            value,
            source: UsageSource::ProbeRefusal(diagnostics),
        }) = &settled
            && failure
                .as_ref()
                .is_none_or(|failure| !Arc::ptr_eq(&failure.usage, value))
        {
            return RenderState::Failed(diagnostics.clone());
        }
        match (failure.as_ref(), settled) {
            (Some(failure), _) => RenderState::Failed(failure.diagnostics.clone()),
            (None, Some(_)) => RenderState::Rendered,
            (None, None) => RenderState::Pending,
        }
    }
}
