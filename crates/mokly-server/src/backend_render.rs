//! Declared document renders and the newest render result of each document.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::Warning;
use mokly_graph::cache::Artifact;
use mokly_model::build_state::BuildDiagnostic;
use mokly_model::usage::CatalogueUsage;

use crate::backend::GraphDocuments;
use crate::diagnostics::FailureText;
use crate::error::{Result, ServerError};

/// The render state of one declared document in its generation.
#[derive(Clone, Debug, PartialEq)]
pub enum RenderState {
    /// No render of the document has ended.
    Pending,
    /// The newest render of the document, with its delivery, succeeded.
    Rendered,
    /// The newest render of the document, or its delivery, failed, with the errors that
    /// the command's reporter prints for it.
    Failed(Arc<[BuildDiagnostic]>),
}

/// The newest render result of each document of one generation whose render has ended.
pub(crate) struct Renders {
    text: Arc<dyn FailureText>,
    results: Mutex<BTreeMap<String, Option<Arc<[BuildDiagnostic]>>>>,
}

impl Renders {
    pub(crate) fn new(text: Arc<dyn FailureText>) -> Self {
        Self {
            text,
            results: Mutex::default(),
        }
    }

    /// Record the end of one render of `route`. The caller holds the route's lock, so
    /// the record and the route's usage change together.
    pub(crate) fn record<T>(&self, route: &str, result: &Result<T>) {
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
    /// Render a declared route, record its usage, and deliver its artifact, all under the
    /// route's lock. A foreground render reports its warnings here; a background render
    /// leaves them to the usage pass. The result of the render and its delivery becomes
    /// the route's newest render result before the lock ends.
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
        let result = match self.generation.render(route) {
            Ok(artifact) => {
                if let Some(document) = &artifact.document
                    && report
                {
                    self.warnings.report(&document.warnings, false);
                }
                if usage.is_none() {
                    *usage = Some(
                        artifact
                            .document
                            .as_ref()
                            .map_or(CatalogueUsage::Unavailable, |document| {
                                document.usage.clone()
                            }),
                    );
                }
                deliver(artifact)
            }
            Err(source) => {
                if report {
                    self.warnings.report(&source.warnings(), true);
                }
                usage.get_or_insert(CatalogueUsage::Unavailable);
                Err(ServerError::Render { source })
            }
        };
        self.renders.record(route, &result);
        result.map(Some)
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
        let warnings = self.render(route, false, |artifact| {
            Ok(artifact
                .document
                .as_ref()
                .map(|document| document.warnings.clone())
                .unwrap_or_default())
        })?;
        Ok(warnings.unwrap_or_default())
    }
}

#[cfg(test)]
#[path = "_tests_/render_state_tests.rs"]
mod render_state_tests;
