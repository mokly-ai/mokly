//! Write the views of a build with no base side through the head-only view pass.

use std::sync::Arc;

use mokly_compare::comparison_types::ViewSink;
use mokly_compare::error::Error;
use mokly_graph::error::{GraphError, InternalError};
use mokly_graph::types::{RenderGeneration, RenderSummary};
use mokly_static::assembly_pass::ViewOutput;

use crate::build::{BuildError, CatalogueBuild, PassStage, PassViews};
use crate::build_changes::{NoOutput, stage_write};
use crate::build_prepare::PreparedHead;

/// The head generation, the summary of its closing validation, and the views that its pass wrote.
pub(crate) type WrittenHead = (Arc<dyn RenderGeneration>, RenderSummary, Option<PassViews>);

impl CatalogueBuild {
    /// Read, validate, and write every head view in the head-only view pass. A build with a
    /// stage opens it first, which protects the output before the first write. An in-memory
    /// build writes nothing.
    pub(crate) fn write_head(
        &self,
        head: &PreparedHead,
        stage: Option<&mut dyn PassStage>,
    ) -> Result<WrittenHead, BuildError> {
        let views = match stage {
            Some(stage) => {
                let writer = stage.open(head.generation.as_ref())?;
                Some(PassViews::head(ViewOutput::head_only(
                    writer,
                    head.generation.clone(),
                )))
            }
            None => None,
        };
        let sink: &dyn ViewSink = match &views {
            Some(views) => views,
            None => &NoOutput,
        };
        match self.changes.head_pass(head.generation.clone(), sink) {
            Ok(summary) => Ok((head.generation.clone(), summary, views)),
            Err(Error::Graph { source }) => Err(head.error(source)),
            Err(failure) => Err(head.error(GraphError::Internal(InternalError::Provider {
                source: Box::new(stage_write(failure)?),
            }))),
        }
    }
}
