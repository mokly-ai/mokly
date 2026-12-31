//! Write the two available documents as the comparison stream delivers each view.

use std::cell::RefCell;
use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_compare::build_comparison::PassSink;
use mokly_compare::comparison_types::{ComparisonResult, ViewKey, ViewSink};
use mokly_graph::cache::Artifact;
use mokly_graph::types::RenderGeneration;
use mokly_model::usage::CatalogueUsage;

use crate::assembly_views;
use crate::comparison_pass_files::BeforeFiles;
use crate::error::{Error, Result};
use crate::live_build::LiveBuild;
use crate::stage_writer::StageWriter;

/// The comparison outcome of a build that wrote its views during the pass.
pub enum PassChanges<'a> {
    /// Both sides completed comparison and wrote provisional output.
    Ready(&'a ComparisonResult),
    /// The pass finished the head and discarded the provisional comparison.
    Unavailable(&'a str),
}

/// Provisional document writes and the usage needed by the closing projections.
pub struct ViewOutput {
    writer: StageWriter,
    head: Arc<dyn RenderGeneration>,
    documents: RefCell<BTreeMap<String, CatalogueUsage>>,
    live: Option<Arc<LiveBuild>>,
    before: RefCell<Option<BeforeFiles>>,
}

impl ViewOutput {
    /// Open the before generation alongside ordinary head writes in the same stage.
    pub fn new(
        writer: StageWriter,
        head: Arc<dyn RenderGeneration>,
        before: Arc<dyn RenderGeneration>,
    ) -> Result<Self> {
        let before = BeforeFiles::new(&writer, before)?;
        Ok(Self {
            writer,
            head,
            documents: RefCell::default(),
            live: None,
            before: RefCell::new(Some(before)),
        })
    }

    /// Use the same head compile that the closing assembly writes.
    pub fn with_live(mut self, live: Option<Arc<LiveBuild>>) -> Self {
        self.live = live;
        self
    }

    /// Leave the head writes and discard the provisional comparison and deferred scratch.
    fn discard_generation(&self) -> Result<()> {
        if let Some(before) = self.before.borrow_mut().take() {
            before.discard()?;
        }
        Ok(())
    }

    pub(crate) fn finish(self) -> (StageWriter, WrittenViews) {
        let views = WrittenViews {
            documents: self.documents.into_inner(),
            before: self.before.into_inner(),
            live: self.live,
        };
        (self.writer, views)
    }

    fn write(
        &self,
        before: Option<(&str, &Artifact)>,
        after: Option<(&str, &Artifact)>,
    ) -> Result<()> {
        if let Some((route, artifact)) = after {
            let plan = self
                .head
                .plans()
                .get(route)
                .ok_or_else(|| Error::Invalid { path: route.into() })?;
            let usage =
                assembly_views::write_document(&self.writer, plan, artifact, self.live.as_deref())?;
            self.documents
                .borrow_mut()
                .insert(plan.route.clone(), usage);
        }
        if let Some((route, artifact)) = before
            && let Some(files) = self.before.borrow_mut().as_mut()
        {
            let equal = after.is_some_and(|(after_route, after)| {
                after_route == route && after.bytes == artifact.bytes
            });
            files.write(route, artifact, equal)?;
        }
        Ok(())
    }
}

impl ViewSink for ViewOutput {
    fn view(
        &self,
        _: ViewKey,
        before: Option<(&str, &Artifact)>,
        after: Option<(&str, &Artifact)>,
    ) -> mokly_compare::error::Result<()> {
        self.write(before, after).map_err(write_error)
    }
}

impl PassSink for ViewOutput {
    fn discard_comparison(&self) -> mokly_compare::error::Result<()> {
        self.discard_generation().map_err(write_error)
    }
}

fn write_error(source: Error) -> mokly_compare::error::Error {
    mokly_compare::error::Error::ViewOutput {
        source: Box::new(source),
    }
}

pub(crate) struct WrittenViews {
    pub(crate) documents: BTreeMap<String, CatalogueUsage>,
    pub(crate) before: Option<BeforeFiles>,
    pub(crate) live: Option<Arc<LiveBuild>>,
}
