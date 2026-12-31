//! Declared document renders and the settlement of each result.

use std::sync::{Arc, atomic::Ordering};

use mokly_catalogue::diagnostic::Warning;
use mokly_graph::cache::Artifact;
use mokly_graph::error::GraphError;
use mokly_model::usage::CatalogueUsage;
use mokly_static::frame_probe;

use crate::backend::GraphDocuments;
use crate::diagnostics::FailureText;
use crate::error::{InternalError, Result, ServerError};
use crate::evidence::Completion;
use crate::probe_completion::ProbeCompletions;
use crate::render_record::{RenderSlot, SettledUsage, UsageSource};
use crate::snapshot::Snapshot;

/// Render settlement settings shared by the backend and its deferred misses.
#[derive(Clone)]
pub(crate) struct Renders {
    /// Whether current documents must accept the hosted frame probe.
    pub(crate) hosted: bool,
    pub(crate) probes: Arc<ProbeCompletions>,
    pub(crate) text: Arc<dyn FailureText>,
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
    /// A probe usage change also records a completion notice here. A generation that
    /// shares the record reads the usage and a refusal. Every other failure stays in
    /// the slot of the generation that rendered it.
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
        if self.hosted {
            let live = result.as_ref().is_ok_and(|artifact| {
                artifact
                    .document
                    .as_ref()
                    .is_some_and(|document| document.story_render_failure().is_none())
            });
            slot.record.live_declined.store(!live, Ordering::Release);
        }
        let previous = slot.settled();
        let mut failure = None;
        let usage = match &result {
            Ok(artifact) => self.settled_usage(previous.clone(), Some(artifact)),
            Err(error) => {
                let diagnostics = Arc::from(self.text.diagnostics(error));
                if matches!(error, ServerError::FrameProbe { .. }) {
                    SettledUsage {
                        value: Arc::new(CatalogueUsage::Unavailable),
                        source: UsageSource::ProbeRefusal(diagnostics),
                    }
                } else {
                    failure = Some(diagnostics);
                    self.settled_usage(previous.clone(), None)
                }
            }
        };
        let probe_changed = usage.is_probe_verdict()
            && previous.is_none_or(|old| !Arc::ptr_eq(&old.value, &usage.value));
        let store = || slot.store(usage, failure);
        if probe_changed {
            self.probes.record(route, store);
        } else {
            store();
        }
        result
    }

    /// The first render that ends fills usage. A later render keeps it, except for
    /// a hosted probe verdict. A refusal writes unavailable usage in [`Self::settle`].
    /// A pass after a refusal writes the document's usage again.
    fn settled_usage(
        &self,
        previous: Option<SettledUsage>,
        artifact: Option<&Arc<Artifact>>,
    ) -> SettledUsage {
        let source = match previous {
            Some(old) if self.hosted && old.refused() && artifact.is_some() => {
                UsageSource::ProbeRecovery
            }
            Some(old) => return old,
            None => UsageSource::First,
        };
        let value = artifact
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
    /// Share probe completions and the render records of views with reusable usage.
    /// Set the new frame delivery mode before calling this method.
    pub fn with_replaced(mut self, previous: &Snapshot) -> Self {
        let Some(probes) = previous
            .documents
            .probe_completions()
            .filter(|_| self.renders.hosted)
        else {
            return self;
        };
        self.renders.probes = probes.clone();
        for (route, plan) in self.generation.plans() {
            if previous.completed.get(route) == Some(&Completion::Ready)
                && previous.document_keys.get(route) == Some(&plan.key.0)
                && let Some(record) = previous.documents.render_record(route)
                && let Some(slot) = RenderSlot::reusing(record)
            {
                self.slots.insert(route.clone(), Arc::new(slot));
            }
        }
        self
    }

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
