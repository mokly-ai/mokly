//! Write the views of a build with no base side through the head-only view pass.

use mokly_compare::comparison_types::ViewSink;
use mokly_compare::error::Error;
use mokly_graph::error::{GraphError, InternalError};
use mokly_graph::types::RenderSummary;
use mokly_static::assembly_pass::ViewOutput;

use crate::build::{BuildError, CatalogueBuild, PassStage, PassViews};
use crate::build_changes::{NoOutput, stage_write};
use crate::build_prepare::PreparedHead;

impl CatalogueBuild {
    /// Read, validate, and write every head view in the head-only view pass, and return the
    /// summary of its closing validation with the views that the pass wrote. A build with a
    /// stage opens it first, which protects the output before the first write. An in-memory
    /// build writes nothing.
    pub(crate) fn write_head(
        &self,
        head: &PreparedHead,
        stage: Option<&mut dyn PassStage>,
    ) -> Result<(RenderSummary, Option<PassViews>), BuildError> {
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
            Ok(summary) => Ok((summary, views)),
            Err(Error::Graph { source }) => Err(head.error(source)),
            Err(failure) => Err(head.error(GraphError::Internal(InternalError::Provider {
                source: Box::new(stage_write(failure)?),
            }))),
        }
    }
}
