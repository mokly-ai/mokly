//! Render assembly's documents ahead of it, and write them in route order.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_graph::cache::Artifact;
use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::types::{DocumentPlan, RenderGeneration};
use mokly_graph::workers::ComparisonTask;
use mokly_model::catalogue::CatalogueModel;
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::usage::CatalogueUsage;
use mokly_model::{namespace, routes};

use crate::error::{Error, InternalError, Result};
use crate::frame_probe;
use crate::stage_writer::StageWriter;
use crate::transaction::Cancellation;

type Rendered = mokly_graph::error::Result<Arc<Artifact>>;

/// Write every planned document. The generation's ordered stream renders a
/// window of documents on its workers while this thread writes them in order.
pub(crate) fn write(
    generation: &dyn RenderGeneration,
    details: &mut BTreeMap<String, EntryDetailV4>,
    writer: &StageWriter,
) -> Result<()> {
    let reads = Reads {
        generation,
        plans: generation.plans().values().collect(),
        results: Mutex::new(BTreeMap::new()),
        stopped: AtomicBool::new(false),
        cancellation: writer.cancellation(),
    };
    let mut writes = Writes {
        reads: &reads,
        model: &generation.catalogue().model,
        details,
        writer,
        written: 0,
        outcome: Ok(()),
    };
    generation.schedule_comparison_stream(&reads, &mut writes);
    writes.outcome?;
    if writes.written != reads.plans.len() {
        return Err(InternalError::IncompleteDocuments.into());
    }
    Ok(())
}

/// Worker side: one render result for each admitted index until it is written.
/// A read that has not started skips after a failed write or a cancelled command.
struct Reads<'a> {
    generation: &'a dyn RenderGeneration,
    plans: Vec<&'a DocumentPlan>,
    results: Mutex<BTreeMap<usize, Rendered>>,
    stopped: AtomicBool,
    cancellation: Arc<dyn Cancellation>,
}

impl Reads<'_> {
    /// Hold a finished read. The lock is taken only after the read returns.
    fn store(&self, index: usize, rendered: Rendered) {
        self.results().insert(index, rendered);
    }

    fn take(&self, index: usize) -> Option<Rendered> {
        self.results().remove(&index)
    }

    fn results(&self) -> MutexGuard<'_, BTreeMap<usize, Rendered>> {
        self.results
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }
}

impl ComparisonTask for Reads<'_> {
    fn run(&self, index: usize) {
        if self.stopped.load(Ordering::Acquire) || self.cancellation.requested() {
            return;
        }
        let Some(plan) = self.plans.get(index) else {
            return;
        };
        self.store(index, self.generation.render(&plan.route));
    }
}

/// Calling-thread side: write head documents and update their details in route order.
struct Writes<'a, 'w> {
    reads: &'a Reads<'a>,
    model: &'a CatalogueModel,
    details: &'w mut BTreeMap<String, EntryDetailV4>,
    writer: &'w StageWriter,
    written: usize,
    outcome: Result<()>,
}

impl ComparisonConsumer for Writes<'_, '_> {
    fn admit(&mut self, index: usize) -> bool {
        index < self.reads.plans.len()
    }

    fn consume(&mut self, index: usize) -> bool {
        self.outcome = self.document(index);
        if self.outcome.is_err() {
            self.reads.stopped.store(true, Ordering::Release);
            return false;
        }
        self.written += 1;
        true
    }
}

impl Writes<'_, '_> {
    fn document(&mut self, index: usize) -> Result<()> {
        self.writer.checkpoint()?;
        let plan = self.reads.plans[index];
        let rendered = match self.reads.take(index) {
            Some(Ok(rendered)) => rendered,
            Some(Err(source)) => {
                return Err(Error::Render {
                    source: Box::new(source),
                });
            }
            None => return Err(InternalError::IncompleteDocuments.into()),
        };
        let usage = write_current_view(self.writer, plan, &rendered)?;
        if plan.viewport.is_some() {
            apply_usage(self.model, self.details, plan, usage.clone());
        }
        Ok(())
    }
}

/// Write the outputs of one current view: its document with the frame probe,
/// then its element map when the view has one. The head-only build and the
/// view pass both write each current view here, so neither writes a document
/// without its map. See the section "Writes" of
/// `docs/protocol/mokly-build-pass.md`. Returns the usage of the document.
pub(crate) fn write_current_view<'a>(
    writer: &StageWriter,
    plan: &DocumentPlan,
    artifact: &'a Artifact,
) -> Result<&'a CatalogueUsage> {
    let route = plan.route.as_str();
    let document = artifact
        .document
        .as_ref()
        .ok_or_else(|| Error::Invalid { path: route.into() })?;
    writer.write_file(
        &namespace::generated(route),
        &frame_probe::inject(document, route)?,
    )?;
    if let Some(elements) = &artifact.elements {
        writer.write_file(&routes::element_map(&plan.key.0), elements)?;
    }
    Ok(&document.usage)
}

/// Attach the staged usage of every planned view before projecting the details.
pub(crate) fn apply_staged_usage(
    generation: &dyn RenderGeneration,
    details: &mut BTreeMap<String, EntryDetailV4>,
    usage: &mut BTreeMap<String, CatalogueUsage>,
) -> Result<()> {
    let model = &generation.catalogue().model;
    for plan in generation.plans().values() {
        let usage = usage
            .remove(&plan.route)
            .ok_or(InternalError::IncompleteDocuments)?;
        apply_usage(model, details, plan, usage);
    }
    Ok(())
}

fn apply_usage(
    model: &CatalogueModel,
    details: &mut BTreeMap<String, EntryDetailV4>,
    plan: &DocumentPlan,
    usage: CatalogueUsage,
) {
    let entry = &model.entries[plan.entry];
    if let Some(detail) = details.get_mut(&entry.metadata.path)
        && let Some(view) = detail.views.iter_mut().find(|view| {
            Some(view.viewport) == plan.viewport && view.color_scheme == plan.color_scheme
        })
    {
        view.usage = usage;
    }
}
