//! Validate comparison slots locally and close both generations after the stream.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};

use crate::cache::Artifact;
use crate::closure::Closure;
use crate::error::{InternalError, Result};
use crate::session::Session;
use crate::types::{ComparisonDocument, RenderGeneration, RenderSummary};
use crate::workers::ValidatedView;

/// Compact validation results for one side, plus closures that its current slots need.
pub struct ViewValidation {
    stopped: Arc<AtomicBool>,
    records: Mutex<Records>,
}

#[derive(Default)]
struct Records {
    views: BTreeMap<String, Result<ValidatedView>>,
    closures: BTreeMap<String, Closure>,
    failed: bool,
}

impl ViewValidation {
    /// Start a side's validation. Both sides share the stop signal for stream reads.
    pub fn new(stopped: Arc<AtomicBool>) -> Self {
        Self {
            stopped,
            records: Mutex::default(),
        }
    }

    /// Check whether a worker already validated or reported a failure for this route.
    pub fn recorded(&self, route: &str) -> bool {
        self.records().views.contains_key(route)
    }

    /// Whether any of this side's view reads failed.
    pub fn failed(&self) -> bool {
        self.records().failed
    }

    /// Validate a route outside the stream and remember its facts independently of the read stop.
    pub fn read(&self, session: &Session, route: &str) -> Option<Arc<Artifact>> {
        let input = self.validate(session, route)?;
        Some(input.artifact)
    }

    /// Run the capture's route-ordered closing checks and retain the validated views.
    pub fn finish(&self, session: &Session) -> Result<RenderSummary> {
        let mut summary = session.validation_summary();
        let mut records = self.records();
        records.closures.clear();
        for (route, view) in std::mem::take(&mut records.views) {
            summary.record_view(&route, view);
        }
        drop(records);
        let (summary, views) = summary.finish()?;
        for view in views.into_values() {
            session.retain_validated_view(view);
        }
        Ok(summary)
    }

    pub(crate) fn comparison_document(
        &self,
        session: &Session,
        route: &str,
    ) -> Result<Arc<Artifact>> {
        if self.stopped.load(Ordering::Acquire) {
            return Err(InternalError::ViewValidationStopped.into());
        }
        let Some(input) = self.validate(session, route) else {
            return Err(InternalError::ViewValidationStopped.into());
        };
        self.records().closures.insert(route.into(), input.closure);
        Ok(input.artifact)
    }

    pub(crate) fn comparison_closure(&self, route: &str) -> Result<Closure> {
        self.records().closures.remove(route).ok_or_else(|| {
            InternalError::MissingViewClosure {
                route: route.into(),
            }
            .into()
        })
    }

    fn validate(&self, session: &Session, route: &str) -> Option<ComparisonDocument> {
        let read = session
            .check_cancelled()
            .and_then(|()| session.validation_input(route, false));
        let record = read.and_then(|input| Ok((ValidatedView::from_input(route, &input)?, input)));
        let mut records = self.records();
        match record {
            Ok((view, input)) => {
                records.views.insert(route.into(), Ok(view));
                Some(input)
            }
            Err(error) => {
                self.stopped.store(true, Ordering::Release);
                records.failed = true;
                records.views.insert(route.into(), Err(error));
                None
            }
        }
    }

    fn records(&self) -> MutexGuard<'_, Records> {
        self.records
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }
}

impl Session {
    /// Use per-view validation for document and closure reads in the comparison stream.
    pub fn for_view_pass(&self, validation: Arc<ViewValidation>) -> Self {
        Self {
            state: self.state.clone(),
            view_validation: Some(validation),
        }
    }
}
