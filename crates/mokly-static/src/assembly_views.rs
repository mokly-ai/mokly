//! Render assembly's documents ahead of it, and write them in route order.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_graph::cache::Artifact;
use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::types::{DocumentPlan, RenderGeneration};
use mokly_graph::workers::ComparisonTask;
use mokly_model::catalogue::CatalogueModel;
use mokly_model::namespace;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::True;
use mokly_model::usage::CatalogueUsage;

use crate::error::{Error, InternalError, Result};
use crate::frame_probe;
use crate::live_build::LiveBuild;
use crate::stage_writer::StageWriter;
use crate::transaction::Cancellation;

type Rendered = mokly_graph::error::Result<Arc<Artifact>>;

/// Write every planned document. The generation's ordered stream renders a
/// window of documents on its workers while this thread writes them in order.
pub(crate) fn write(
    generation: &dyn RenderGeneration,
    details: &mut BTreeMap<String, EntryDetail>,
    writer: &StageWriter,
    live: Option<&LiveBuild>,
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
        live,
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
    details: &'w mut BTreeMap<String, EntryDetail>,
    writer: &'w StageWriter,
    live: Option<&'w LiveBuild>,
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
        let document = write_document(self.writer, plan, &rendered, self.live)?;
        if plan.viewport.is_some() {
            apply_document(self.model, self.details, plan, document);
        }
        Ok(())
    }
}

/// Write the current document with its frame probe and any live nodes.
pub(crate) fn write_document(
    writer: &StageWriter,
    plan: &DocumentPlan,
    artifact: &Artifact,
    live: Option<&LiveBuild>,
) -> Result<WrittenDocument> {
    let route = &plan.route;
    let document = artifact.document.as_ref().ok_or_else(|| Error::Invalid {
        path: route.clone(),
    })?;
    let live = live.filter(|_| document.story_render_failure().is_none());
    let map = match live {
        Some(live) => live.map(plan)?,
        None => None,
    };
    let is_live = map.is_some();
    writer.write_file(
        &namespace::generated(route),
        &frame_probe::inject_with_live(document, route, map)?,
    )?;
    if let Some(live) = live {
        live.record_staged(plan, is_live);
    }
    Ok(WrittenDocument {
        usage: document.usage.clone(),
        live: is_live.then_some(True),
    })
}

pub(crate) struct WrittenDocument {
    usage: CatalogueUsage,
    live: Option<True>,
}

/// Attach the staged fields of every planned view before projecting the details.
pub(crate) fn apply_staged(
    generation: &dyn RenderGeneration,
    details: &mut BTreeMap<String, EntryDetail>,
    documents: &mut BTreeMap<String, WrittenDocument>,
) -> Result<()> {
    let model = &generation.catalogue().model;
    for plan in generation.plans().values() {
        let document = documents
            .remove(&plan.route)
            .ok_or(InternalError::IncompleteDocuments)?;
        apply_document(model, details, plan, document);
    }
    Ok(())
}

fn apply_document(
    model: &CatalogueModel,
    details: &mut BTreeMap<String, EntryDetail>,
    plan: &DocumentPlan,
    document: WrittenDocument,
) {
    let entry = &model.entries[plan.entry];
    if let Some(detail) = details.get_mut(&entry.metadata.path)
        && let Some(view) = detail.views.iter_mut().find(|view| {
            Some(view.viewport) == plan.viewport && view.color_scheme == plan.color_scheme
        })
    {
        view.usage = document.usage;
        view.live = document.live;
    }
}
