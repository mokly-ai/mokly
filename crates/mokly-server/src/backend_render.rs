//! Declared document renders and the newest render result of each document.

use std::collections::BTreeMap;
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

/// The newest render result of each document of one generation whose render has ended.
#[derive(Clone)]
pub(crate) struct Renders {
    /// Whether current documents must accept the hosted frame probe.
    pub(crate) hosted: bool,
    text: Arc<dyn FailureText>,
    results: Arc<Mutex<RenderResults>>,
}

type RenderResults = BTreeMap<String, Option<Arc<[BuildDiagnostic]>>>;

impl Renders {
    pub(crate) fn new(text: Arc<dyn FailureText>, hosted: bool) -> Self {
        Self {
            hosted,
            text,
            results: Arc::default(),
        }
    }

    /// Check the render, fill the route's usage once, and record its newest result.
    pub(crate) fn settle(
        &self,
        route: &str,
        usage: &mut MutexGuard<'_, Option<CatalogueUsage>>,
        outcome: std::result::Result<Arc<Artifact>, GraphError>,
    ) -> Result<Arc<Artifact>> {
        let result = match outcome {
            Ok(artifact) => self.check_artifact(route, artifact),
            Err(source) => Err(ServerError::Render { source }),
        };
        usage.get_or_insert_with(|| {
            result
                .as_ref()
                .ok()
                .and_then(|artifact| artifact.document.as_ref())
                .map_or(CatalogueUsage::Unavailable, |document| {
                    document.usage.clone()
                })
        });
        self.record(route, &result);
        result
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

    fn record(&self, route: &str, result: &Result<Arc<Artifact>>) {
        let failure = result
            .as_ref()
            .err()
            .map(|error| Arc::from(self.text.diagnostics(error)));
        let mut results = self
            .results
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if let Some(slot) = results.get_mut(route) {
            *slot = failure;
        } else {
            results.insert(route.to_owned(), failure);
        }
    }

    /// The render state of `route`.
    pub(crate) fn state(&self, route: &str) -> RenderState {
        match self
            .results
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .get(route)
        {
            None => RenderState::Pending,
            Some(None) => RenderState::Rendered,
            Some(Some(diagnostics)) => RenderState::Failed(diagnostics.clone()),
        }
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
        let Some(lock) = self.locks.get(route) else {
            return Ok(None);
        };
        let mut usage = lock.lock().unwrap_or_else(|error| error.into_inner());
        match self
            .renders
            .settle(route, &mut usage, self.generation.render(route))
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
        if self.locks.get(route).is_some_and(|state| {
            state
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .is_some()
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
