//! Independent paired-view inputs without resource memo or parsed CSS access.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_css::match_tree::MatchTree;
use mokly_graph::cache::Artifact;
use mokly_graph::comparison_input::{ComparisonFallback, RetainedComparisonInput};
use mokly_graph::comparison_proof::{ComparisonRead, ContentIdentity, ProofMode};
use mokly_graph::document_codec::EncodedView;
use mokly_graph::types::{ComparisonDocument, RenderGeneration};
use mokly_model::review_affected::ReviewSide;

use crate::comparison_documents;
use crate::comparison_error::CompareResult;
use crate::comparison_read_limit::{self, SideReadLimit};
use crate::comparison_resources::{self, Resources};
use crate::error::Result;
use crate::instance_policy::Transparency;
use crate::reuse_generation::RecordingGeneration;
use crate::reuse_probes::Probes;
use crate::reuse_reads::Recorder;
use crate::view_material::MaterialComparison;

/// Owned transient inputs, released after the ordered consumer finishes one view.
pub(crate) struct PreparedView {
    pub(crate) recorder: Option<Arc<Recorder>>,
    /// Base and head artifacts, with no borrowed document fields.
    pub(crate) artifacts: [Option<Arc<Artifact>>; 2],
    /// Validated closures with no relocation aliases yet.
    pub(crate) resources: Resources,
    /// Base and head root matching arenas.
    pub(crate) trees: [Option<Arc<MatchTree>>; 2],
    /// Ignore regions that hide their content on both sides.
    pub(crate) ignored: BTreeSet<String>,
    /// Independent material for a paired view whose entry did not move.
    pub(crate) material: Option<MaterialComparison>,
    /// Exact bytes and retained metadata are equal, with no path projection changes.
    pub(crate) equal_document: bool,
}

/// A worker result either owns completed inputs or defers all source work.
pub(crate) enum ViewInput {
    Ready(Box<PreparedView>),
    Deferred(Option<Box<dyn ComparisonFallback>>),
}

/// Read a paired view without shared comparison caches.
pub(crate) trait ViewPreparation: Send + Sync {
    /// Prepare retained base inputs and defer uncaptured source work.
    /// Build and publish prepare uncaptured inputs on workers with side read permits.
    /// A thread with a read permit never waits for another, because a blocking
    /// wait can run another comparison task on that thread.
    /// Serve leaves them in the ordered pass because its workers also serve
    /// foreground requests and base calls wait at an admission gate.
    /// A failed retained restore keeps its ordered fallback under either policy.
    /// The comparison returns the first view's error in order. A later worker's
    /// fatal base read can already have reached the source failure channel.
    fn retained(&self, before: Option<&str>, after: Option<&str>, moved: bool)
    -> Result<ViewInput>;
    /// Read documents before closures; open a failed restore recipe once, in order.
    fn prepare(
        &self,
        before: Option<&str>,
        after: Option<&str>,
        moved: bool,
        retained: Option<RetainedComparisonInput>,
    ) -> Result<PreparedView>;
}

/// Generation dependencies and accepted path mappings for independent preparation.
pub(crate) struct Preparation<'a> {
    pub(crate) recording: Option<&'a AtomicBool>,
    pub(crate) probes: Option<&'a Arc<Probes>>,
    /// Checked base generation.
    pub(crate) before: &'a dyn RenderGeneration,
    /// Checked head generation.
    pub(crate) after: &'a dyn RenderGeneration,
    /// Accepted entry relocations, fixed before view preparation starts.
    pub(crate) paths: &'a BTreeMap<String, String>,
    pub(crate) transparent: &'a Transparency,
    /// Catalogue pairing preserved every original path spelling.
    pub(crate) paths_preserved: bool,
    /// Bounds of source reads for uncaptured inputs prepared by workers.
    pub(crate) reads: Option<&'a SideReadLimit>,
    /// Both generations supply codec identities from validated slot inputs.
    pub(crate) view_pass: bool,
}

impl ViewPreparation for Preparation<'_> {
    fn retained(
        &self,
        before: Option<&str>,
        after: Option<&str>,
        moved: bool,
    ) -> Result<ViewInput> {
        if let Some(recorder) = self.new_recorder() {
            let previous = RecordingGeneration {
                inner: self.before,
                recorder: &recorder,
                side: ReviewSide::Before,
            };
            let current = RecordingGeneration {
                inner: self.after,
                recorder: &recorder,
                side: ReviewSide::After,
            };
            let input = Preparation {
                before: &previous,
                after: &current,
                paths: self.paths,
                transparent: self.transparent,
                paths_preserved: self.paths_preserved,
                probes: None,
                recording: None,
                reads: self.reads,
                view_pass: self.view_pass,
            }
            .retained(before, after, moved)?;
            return Ok(match input {
                ViewInput::Ready(mut prepared) => {
                    prepared.recorder = Some(recorder);
                    ViewInput::Ready(prepared)
                }
                deferred => deferred,
            });
        }
        if !moved
            && self.paths_preserved
            && before == after
            && let Some(route) = before
            && let Some(evidence) = self.before.retained_document_evidence(route)
        {
            let head = self.after.comparison_document(route).compare()?;
            let equal = self.head_identity(route, &head) == Some(evidence.identity);
            let retained = if equal {
                Some(RetainedComparisonInput::Ready(ComparisonDocument {
                    artifact: head.clone(),
                    closure: evidence.closure,
                }))
            } else {
                self.before.retained_comparison_input(route)
            };
            return match retained {
                Some(RetainedComparisonInput::Ready(input)) => {
                    let artifacts = [Some(input.artifact.clone()), Some(head)];
                    let resources = comparison_resources::closures(
                        self.before,
                        self.after,
                        before,
                        after,
                        Some(RetainedComparisonInput::Ready(input)),
                        None,
                    )?;
                    Ok(ViewInput::Ready(Box::new(comparison_documents::prepare(
                        artifacts,
                        resources,
                        [before, after],
                        self.paths,
                        moved,
                        equal,
                        self.transparent,
                    ))))
                }
                Some(RetainedComparisonInput::Deferred(recipe)) => {
                    Ok(ViewInput::Deferred(Some(recipe)))
                }
                None => Ok(ViewInput::Deferred(None)),
            };
        }
        let retained = before.and_then(|route| self.before.retained_comparison_input(route));
        match retained {
            Some(RetainedComparisonInput::Deferred(recipe)) => {
                Ok(ViewInput::Deferred(Some(recipe)))
            }
            None if before.is_some() => Ok(ViewInput::Deferred(None)),
            retained => Ok(ViewInput::Ready(Box::new(
                self.prepare(before, after, moved, retained)?,
            ))),
        }
    }

    fn prepare(
        &self,
        before_route: Option<&str>,
        after_route: Option<&str>,
        moved: bool,
        retained: Option<RetainedComparisonInput>,
    ) -> Result<PreparedView> {
        if let Some(recorder) = self.new_recorder() {
            let previous = RecordingGeneration {
                inner: self.before,
                recorder: &recorder,
                side: ReviewSide::Before,
            };
            let current = RecordingGeneration {
                inner: self.after,
                recorder: &recorder,
                side: ReviewSide::After,
            };
            let fallback = matches!(&retained, Some(RetainedComparisonInput::Deferred(_)));
            let mut prepared = Preparation {
                before: &previous,
                after: &current,
                paths: self.paths,
                transparent: self.transparent,
                paths_preserved: self.paths_preserved,
                probes: None,
                recording: None,
                reads: self.reads,
                view_pass: self.view_pass,
            }
            .prepare(before_route, after_route, moved, retained)?;
            if fallback {
                recorder.invalidate();
            }
            prepared.recorder = Some(recorder);
            return Ok(prepared);
        }
        let reads = if before_route.is_some() && retained.is_none() {
            self.reads
        } else {
            None
        };
        let before = match (&retained, before_route) {
            (Some(RetainedComparisonInput::Ready(input)), _) => Some(input.artifact.clone()),
            (Some(RetainedComparisonInput::Deferred(recipe)), Some(route)) => {
                Some(recipe.document(route).compare()?)
            }
            (_, Some(route)) => Some(
                comparison_read_limit::read(reads, ReviewSide::Before, || {
                    self.before.comparison_document(route)
                })
                .compare()?,
            ),
            _ => None,
        };
        let after = after_route
            .map(|route| {
                comparison_read_limit::read(reads, ReviewSide::After, || {
                    self.after.comparison_document(route)
                })
                .compare()
            })
            .transpose()?;
        let artifacts = [before, after];
        let resources = comparison_resources::closures(
            self.before,
            self.after,
            before_route,
            after_route,
            retained,
            reads,
        )?;
        Ok(comparison_documents::prepare(
            artifacts,
            resources,
            [before_route, after_route],
            self.paths,
            moved,
            false,
            self.transparent,
        ))
    }
}

impl Preparation<'_> {
    fn head_identity(&self, route: &str, artifact: &Artifact) -> Option<ContentIdentity> {
        if self.view_pass {
            self.after
                .comparison_identity(ComparisonRead::Document, route, ProofMode::Retained)
        } else {
            EncodedView::comparison_identity(artifact).ok()
        }
    }

    fn new_recorder(&self) -> Option<Arc<Recorder>> {
        if !self
            .recording
            .is_some_and(|recording| recording.load(Ordering::Acquire))
        {
            return None;
        }
        self.probes.and_then(Recorder::new)
    }
}

#[cfg(test)]
#[path = "_tests_/equal_preparation/mod.rs"]
mod equal_preparation_tests;
