//! Validate comparison slots locally and close both generations after the stream.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};

use crate::cache::Artifact;
use crate::closure::Closure;
use crate::collection_input::{DocumentEncoder, EncodedComparisonDocument};
use crate::comparison_input::{RetainedComparisonInput, RetainedDocumentEvidence};
use crate::comparison_proof::{ComparisonRead, ContentIdentity, content_identity};
use crate::document_codec::EncodedView;
use crate::error::{InternalError, Result};
use crate::key::NodeKey;
use crate::session::Session;
use crate::types::{ComparisonDocument, RenderGeneration, RenderSummary};
use crate::view_lead;
pub use crate::view_pass::ViewPassReads;
use crate::workers::ValidatedView;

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
    composed: usize,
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
    session: &'a Session,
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

    /// The number of this side's successful reads that composed their document. A read that
    /// the render cache served, or that took a held composition, does not count.
    pub fn composed_reads(&self) -> usize {
        self.records().composed
    }

    /// Validate a route outside the stream and remember its facts independently of the read stop.
    pub fn read(&self, session: &Session, route: &str) -> Option<Arc<Artifact>> {
        let input = self.validate(session, route, None)?;
        Some(input.artifact)
    }

    /// Validate a stream read and lend its checked input to the comparison worker.
    pub fn read_slot<'a>(
        &'a self,
        session: &'a Session,
        route: &'a str,
    ) -> Option<ValidatedSlot<'a>> {
        self.read_paired_slot(session, route, None)
    }

    /// Validate a base slot with a held head composition as a fallback for an equal plan key.
    pub fn read_paired_slot<'a>(
        &'a self,
        session: &'a Session,
        route: &'a str,
        head: Option<&ValidatedSlot<'_>>,
    ) -> Option<ValidatedSlot<'a>> {
        if self.stopped.load(Ordering::Acquire) {
            return None;
        }
        let head = head
            .filter(|slot| {
                let base = session.state.plans.get(route);
                let head = slot.session.state.plans.get(slot.route);
                matches!((base, head), (Some(base), Some(head)) if base.key == head.key)
            })
            .and_then(|slot| slot.validation.input(slot.route));
        let fallback = head.as_ref().map(|input| &input.document.artifact);
        let document = self.validate(session, route, fallback)?;
        let identity = head
            .filter(|head| Arc::ptr_eq(&head.document.artifact, &document.artifact))
            .and_then(|head| head.identity.get().copied().flatten());
        Some(self.install_slot(session, route, document, identity))
    }

    /// Validate and pack a head view before the stream admits its slot.
    pub fn read_lead(&self, session: &Session, route: &str) -> Option<EncodedComparisonDocument> {
        if self.stopped.load(Ordering::Acquire) {
            return None;
        }
        let input = self.validate(session, route, None)?;
        self.checked(
            route,
            EncodedComparisonDocument::encode(route, input, &DocumentEncoder),
        )
    }

    /// Install a packed head read and cache a restored composition if the base has the same key.
    pub fn install_lead<'a>(
        &'a self,
        session: &'a Session,
        route: &'a str,
        packed: EncodedComparisonDocument,
        base_key: Option<&NodeKey>,
    ) -> Option<ValidatedSlot<'a>> {
        if self.stopped.load(Ordering::Acquire) {
            return None;
        }
        let document =
            self.checked(route, view_lead::restore(session, route, &packed, base_key))?;
        Some(self.install_slot(session, route, document, Some(packed.identity)))
    }

    /// Restore a checked head artifact for head-only output after a base failure.
    pub fn recover_lead(
        &self,
        session: &Session,
        route: &str,
        packed: EncodedComparisonDocument,
    ) -> Option<Arc<Artifact>> {
        self.checked(
            route,
            view_lead::artifact(session, route, &packed.document, None),
        )
    }

    fn install_slot<'a>(
        &'a self,
        session: &'a Session,
        route: &'a str,
        document: ComparisonDocument,
        identity: Option<ContentIdentity>,
    ) -> ValidatedSlot<'a> {
        self.records().inputs.insert(
            route.into(),
            Arc::new(SlotInput {
                document,
                identity: identity.map_or_else(OnceLock::new, |value| OnceLock::from(Some(value))),
            }),
        );
        ValidatedSlot {
            validation: self,
            session,
            route,
        }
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

    fn validate(
        &self,
        session: &Session,
        route: &str,
        fallback: Option<&Arc<Artifact>>,
    ) -> Option<ComparisonDocument> {
        let read = session
            .check_cancelled()
            .and_then(|()| session.validation_input_with_fallback(route, false, fallback));
        let record = read.and_then(|(input, composed)| {
            Ok((ValidatedView::from_input(route, &input)?, input, composed))
        });
        let (view, input, composed) = self.checked(route, record)?;
        let mut records = self.records();
        records.views.insert(route.into(), Ok(view));
        records.composed += usize::from(composed);
        Some(input)
    }

    fn checked<T>(&self, route: &str, result: Result<T>) -> Option<T> {
        match result {
            Ok(value) => Some(value),
            Err(error) => {
                let mut records = self.records();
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
