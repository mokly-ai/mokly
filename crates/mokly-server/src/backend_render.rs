//! Declared document renders and the newest render result of each document.

use std::sync::{Arc, Mutex, MutexGuard};

use mokly_catalogue::diagnostic::Warning;
use mokly_graph::cache::Artifact;
use mokly_graph::error::GraphError;
use mokly_model::build_state::BuildDiagnostic;
use mokly_model::usage::CatalogueUsage;
use mokly_static::frame_probe;

use crate::backend::GraphDocuments;
use crate::diagnostics::FailureText;
use crate::error::{InternalError, Result, ServerError};
use crate::probe_completion::ProbeCompletions;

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

/// A route's render gate and settled record. Only [`Renders::settle`] writes the
/// record, which stores usage and the newest result together. Readers can check
/// the record while another render runs.
#[derive(Default)]
pub(crate) struct RenderSlot {
    pub(crate) gate: Mutex<()>,
    record: Mutex<Option<RenderRecord>>,
}

struct RenderRecord {
    usage: SettledUsage,
    failure: Option<Arc<[BuildDiagnostic]>>,
}

#[derive(Clone)]
struct SettledUsage {
    value: Arc<CatalogueUsage>,
    source: UsageSource,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum UsageSource {
    First,
    ProbeRefusal,
    ProbeRecovery,
}

impl RenderSlot {
    pub(crate) fn lock(&self) -> MutexGuard<'_, ()> {
        self.gate.lock().unwrap_or_else(|error| error.into_inner())
    }

    fn record(&self) -> MutexGuard<'_, Option<RenderRecord>> {
        self.record
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    pub(crate) fn has_usage(&self) -> bool {
        self.record().is_some()
    }

    pub(crate) fn usage(&self) -> Option<CatalogueUsage> {
        let _route = self.lock();
        let usage = self.record().as_ref()?.usage.value.clone();
        Some(usage.as_ref().clone())
    }

    pub(crate) fn probe_usage(&self) -> Option<Arc<CatalogueUsage>> {
        let record = self.record();
        let usage = &record.as_ref()?.usage;
        (usage.source != UsageSource::First).then(|| usage.value.clone())
    }

    pub(crate) fn probe_refused(&self) -> bool {
        self.record()
            .as_ref()
            .is_some_and(|record| record.usage.source == UsageSource::ProbeRefusal)
    }

    pub(crate) fn state(&self) -> RenderState {
        match self.record().as_ref() {
            None => RenderState::Pending,
            Some(RenderRecord { failure: None, .. }) => RenderState::Rendered,
            Some(RenderRecord {
                failure: Some(diagnostics),
                ..
            }) => RenderState::Failed(diagnostics.clone()),
        }
    }
}

/// Render settlement settings shared by the backend and its deferred misses.
#[derive(Clone)]
pub(crate) struct Renders {
    /// Whether current documents must accept the hosted frame probe.
    pub(crate) hosted: bool,
    pub(crate) probes: Arc<ProbeCompletions>,
    text: Arc<dyn FailureText>,
}

impl Renders {
    pub(crate) fn new(text: Arc<dyn FailureText>, hosted: bool) -> Self {
        Self {
            hosted,
            text,
            probes: Arc::default(),
        }
    }

    /// Each caller holds the route gate from rendering through settlement and delivery.
    /// Settle writes the usage and the newest result before delivery starts.
    /// A probe usage change also records a completion notice here.
    pub(crate) fn settle(
        &self,
        route: &str,
        slot: &RenderSlot,
        outcome: std::result::Result<Arc<Artifact>, GraphError>,
    ) -> Result<Arc<Artifact>> {
        let result = match outcome {
            Ok(artifact) => self.check_artifact(route, artifact),
            Err(source) => Err(ServerError::Render { source }),
        };
        let previous = slot.record().as_ref().map(|record| record.usage.clone());
        let usage = self.settled_usage(previous.clone(), &result);
        let probe_changed = usage.source != UsageSource::First
            && previous.is_none_or(|old| !Arc::ptr_eq(&old.value, &usage.value));
        let failure = result
            .as_ref()
            .err()
            .map(|error| Arc::from(self.text.diagnostics(error)));
        let store = || {
            let _previous = slot.record().replace(RenderRecord { usage, failure });
        };
        if probe_changed {
            self.probes.record(route, store);
        } else {
            store();
        }
        result
    }

    /// The first render that ends fills usage. A later render keeps it, except for
    /// a hosted probe verdict. A refusal writes unavailable usage. A pass after
    /// a refusal writes the document's usage again.
    fn settled_usage(
        &self,
        previous: Option<SettledUsage>,
        result: &Result<Arc<Artifact>>,
    ) -> SettledUsage {
        if matches!(result, Err(ServerError::FrameProbe { .. })) {
            return SettledUsage {
                value: Arc::new(CatalogueUsage::Unavailable),
                source: UsageSource::ProbeRefusal,
            };
        }
        let source = match previous {
            Some(old)
                if self.hosted && old.source == UsageSource::ProbeRefusal && result.is_ok() =>
            {
                UsageSource::ProbeRecovery
            }
            Some(old) => return old,
            None => UsageSource::First,
        };
        let value = result
            .as_ref()
            .ok()
            .and_then(|artifact| artifact.document.as_ref())
            .map_or(CatalogueUsage::Unavailable, |document| {
                document.usage.clone()
            });
        SettledUsage {
            value: Arc::new(value),
            source,
        }
    }

    fn check_artifact(&self, route: &str, artifact: Arc<Artifact>) -> Result<Arc<Artifact>> {
        if self.hosted {
            let document =
                artifact
                    .document
                    .as_ref()
                    .ok_or_else(|| InternalError::MissingDocument {
                        route: route.into(),
                    })?;
            if let Err(source) = frame_probe::check(document, route) {
                return Err(ServerError::FrameProbe {
                    source: Box::new(source),
                    warnings: document.warnings.clone(),
                });
            }
        }
        Ok(artifact)
    }
}

impl GraphDocuments {
    /// Render, settle, and deliver a declared route under its lock. A foreground render
    /// reports its warnings here. A background render leaves them to the usage pass.
    pub(crate) fn render<T>(
        &self,
        route: &str,
        report: bool,
        deliver: impl FnOnce(Arc<Artifact>) -> Result<T>,
    ) -> Result<Option<T>> {
        let Some(slot) = self.slots.get(route) else {
            return Ok(None);
        };
        let _render = slot.lock();
        match self
            .renders
            .settle(route, slot, self.generation.render(route))
        {
            Ok(artifact) => {
                if let Some(document) = &artifact.document
                    && report
                {
                    self.warnings.report(&document.warnings, false);
                }
                deliver(artifact).map(Some)
            }
            Err(error) => {
                if report && let Some(warnings) = error.render_warnings() {
                    self.warnings.report(&warnings, true);
                }
                if report
                    && matches!(error, ServerError::FrameProbe { .. })
                    && let Some(diagnostics) = self.renders.probes.diagnostics()
                {
                    diagnostics.failed(&error);
                }
                Err(error)
            }
        }
    }

    /// Render one background document unless its usage is already settled, and return its
    /// warnings unreported.
    pub(crate) fn background_document(&self, route: &str) -> Result<Vec<Warning>> {
        if self.slots.get(route).is_some_and(|slot| {
            let _render = slot.lock();
            slot.has_usage()
        }) {
            return Ok(Vec::new());
        }
        let warnings = self.render(route, false, |artifact| Ok(background_warnings(artifact)))?;
        Ok(warnings.unwrap_or_default())
    }
}

/// Return the composition warnings for the usage pass to report.
pub(crate) fn background_warnings(artifact: Arc<Artifact>) -> Vec<Warning> {
    artifact
        .document
        .as_ref()
        .map_or_else(Vec::new, |document| document.warnings.clone())
}

#[cfg(test)]
#[path = "_tests_/render_state_tests.rs"]
mod render_state_tests;
