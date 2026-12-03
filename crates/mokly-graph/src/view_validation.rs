//! Validate comparison slots locally and close both generations after the stream.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};

use crate::cache::Artifact;
use crate::closure::Closure;
use crate::comparison_input::{RetainedComparisonInput, RetainedDocumentEvidence};
use crate::comparison_proof::{ComparisonRead, ContentIdentity, content_identity};
use crate::comparison_stream::{self, ComparisonConsumer};
use crate::document_codec::EncodedView;
use crate::error::{InternalError, Result};
use crate::session::Session;
use crate::types::{ComparisonDocument, RenderGeneration, RenderSummary};
use crate::workers::{ComparisonTask, RenderWorkers, ThreadWorkers, ValidatedView};

/// Compact validation results for one side, plus the inputs of its active reads.
pub struct ViewValidation {
    stopped: Arc<AtomicBool>,
    records: Mutex<Records>,
}

#[derive(Default)]
struct Records {
    views: BTreeMap<String, Result<ValidatedView>>,
    inputs: BTreeMap<String, Arc<SlotInput>>,
    failed: bool,
}

struct SlotInput {
    document: ComparisonDocument,
    identity: OnceLock<Option<ContentIdentity>>,
}

impl SlotInput {
    fn identity(&self) -> Option<ContentIdentity> {
        *self
            .identity
            .get_or_init(|| EncodedView::comparison_identity(&self.document.artifact).ok())
    }
}

/// Keep the checked document and closure available until the worker finishes preparing the slot.
pub struct ValidatedSlot<'a> {
    validation: &'a ViewValidation,
    route: &'a str,
}

impl Drop for ValidatedSlot<'_> {
    fn drop(&mut self) {
        self.validation.records().inputs.remove(self.route);
    }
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

    /// Validate a stream read and lend its checked input to the comparison worker.
    pub fn read_slot<'a>(&'a self, session: &Session, route: &'a str) -> Option<ValidatedSlot<'a>> {
        if self.stopped.load(Ordering::Acquire) {
            return None;
        }
        let document = self.validate(session, route)?;
        self.records().inputs.insert(
            route.into(),
            Arc::new(SlotInput {
                document,
                identity: OnceLock::new(),
            }),
        );
        Some(ValidatedSlot {
            validation: self,
            route,
        })
    }

    /// Run the capture's route-ordered closing checks and retain the validated views.
    pub fn finish(&self, session: &Session) -> Result<RenderSummary> {
        let mut summary = session.validation_summary();
        let mut records = self.records();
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

    pub(crate) fn comparison_document(&self, route: &str) -> Result<Arc<Artifact>> {
        if self.stopped.load(Ordering::Acquire) {
            return Err(InternalError::ViewValidationStopped.into());
        }
        self.input(route)
            .map(|input| input.document.artifact.clone())
            .ok_or_else(|| InternalError::ViewValidationStopped.into())
    }

    pub(crate) fn comparison_closure(&self, route: &str) -> Result<Closure> {
        self.input(route)
            .map(|input| input.document.closure.clone())
            .ok_or_else(|| {
                InternalError::MissingViewClosure {
                    route: route.into(),
                }
                .into()
            })
    }

    pub(crate) fn retained_document_evidence(
        &self,
        route: &str,
    ) -> Option<RetainedDocumentEvidence> {
        let input = self.input(route)?;
        Some(RetainedDocumentEvidence {
            identity: input.identity()?,
            closure: input.document.closure.clone(),
        })
    }

    pub(crate) fn retained_comparison_input(&self, route: &str) -> Option<RetainedComparisonInput> {
        let input = self.input(route)?;
        Some(RetainedComparisonInput::Ready(ComparisonDocument {
            artifact: input.document.artifact.clone(),
            closure: input.document.closure.clone(),
        }))
    }

    pub(crate) fn comparison_identity(
        &self,
        read: ComparisonRead,
        route: &str,
    ) -> Option<ContentIdentity> {
        let input = self.input(route)?;
        match read {
            ComparisonRead::Document => input.identity(),
            ComparisonRead::Closure => Some(content_identity(
                &serde_json::to_vec(&input.document.closure).ok()?,
            )),
            ComparisonRead::Resource => None,
        }
    }

    fn input(&self, route: &str) -> Option<Arc<SlotInput>> {
        self.records().inputs.get(route).cloned()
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

/// Read the available sides of one admitted slot before preparing its comparison.
pub trait ViewPassReads: Send + Sync {
    /// Keep the validated inputs available during this task's preparation.
    fn run(&self, index: usize, task: &dyn ComparisonTask);
}

pub(crate) struct ViewPass {
    pub(crate) validation: Arc<ViewValidation>,
    slot_schedule: Option<SlotSchedule>,
}

struct SlotSchedule {
    reads: Arc<dyn ViewPassReads>,
    workers: ThreadWorkers,
}

impl SlotSchedule {
    fn window(&self) -> usize {
        self.workers.comparison_parallelism().saturating_mul(4)
    }
}

impl ViewPass {
    fn new(
        validation: Arc<ViewValidation>,
        reads: Option<Arc<dyn ViewPassReads>>,
        workers: &dyn RenderWorkers,
    ) -> Result<Self> {
        let slot_schedule = reads
            .map(|reads| -> Result<_> {
                let count = workers.comparison_parallelism().max(1).saturating_mul(2);
                let workers = ThreadWorkers::new(count)?;
                Ok(SlotSchedule { reads, workers })
            })
            .transpose()?;
        Ok(Self {
            validation,
            slot_schedule,
        })
    }

    pub(crate) fn schedule(
        &self,
        workers: &dyn RenderWorkers,
        task: &dyn ComparisonTask,
        consumer: &mut dyn ComparisonConsumer,
    ) {
        if let Some(schedule) = &self.slot_schedule {
            let slot = SlotTask {
                reads: schedule.reads.as_ref(),
                task,
            };
            comparison_stream::parallel(&schedule.workers.pool, schedule.window(), &slot, consumer);
        } else {
            workers.comparison_stream(task, consumer);
        }
    }
}

struct SlotTask<'a> {
    reads: &'a dyn ViewPassReads,
    task: &'a dyn ComparisonTask,
}

impl ComparisonTask for SlotTask<'_> {
    fn run(&self, index: usize) {
        self.reads.run(index, self.task);
    }
}

impl Session {
    /// Use validated inputs in the comparison stream and optionally drive each slot's reads.
    pub fn for_view_pass(
        &self,
        validation: Arc<ViewValidation>,
        reads: Option<Arc<dyn ViewPassReads>>,
    ) -> Result<Self> {
        let pass = ViewPass::new(validation, reads, self.state.workers.as_ref())?;
        Ok(Self {
            state: self.state.clone(),
            view_pass: Some(Arc::new(pass)),
        })
    }

    /// Maximum number of live slots when this session runs the build view pass.
    pub fn view_pass_window(&self) -> Option<usize> {
        self.view_pass
            .as_ref()
            .and_then(|pass| pass.slot_schedule.as_ref())
            .map(SlotSchedule::window)
    }
}

#[cfg(test)]
#[path = "_tests_/view_pass_stream_tests.rs"]
mod view_pass_stream_tests;
