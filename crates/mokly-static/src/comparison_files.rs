//! Write the base documents and closure at their unchanged relative addresses.

use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGeneration;
use mokly_model::review_affected::ReviewSide;
use mokly_model::routes;

use crate::error::{Error, InternalError, Result};
use crate::resource_bytes;
use crate::stage_writer::PendingComparison;

pub(crate) fn graph<T>(result: std::result::Result<T, GraphError>) -> Result<T> {
    match result {
        Ok(value) => Ok(value),
        Err(GraphError::InputsChanged { path }) => Err(Error::InputsChanged { path }),
        Err(source) => Err(Error::Render {
            source: Box::new(source),
        }),
    }
}

/// Write every before document and resource into the pending generation.
pub(crate) fn write_before(
    generation: &dyn RenderGeneration,
    writer: &mut PendingComparison<'_>,
) -> Result<()> {
    for plan in generation.plans().values() {
        writer.checkpoint()?;
        let artifact = graph(generation.render(&plan.route))?;
        writer.write(
            &routes::comparison_snapshot(
                ReviewSide::Before,
                &format!("mokly-generated/{}", plan.route),
            ),
            &artifact.bytes,
        )?;
    }
    for route in generation.resource_routes() {
        writer.checkpoint()?;
        let path =
            routes::comparison_snapshot(ReviewSide::Before, &format!("mokly-generated/{route}"));
        let bytes = resource_bytes::generated(generation, &route, &path)?.ok_or_else(|| {
            Error::Invalid {
                path: route.clone(),
            }
        })?;
        writer.write(&path, &bytes)?;
    }
    for path in generation.public_files() {
        writer.checkpoint()?;
        let route = format!("static/{path}");
        let bytes = graph(generation.resource_bytes(&route))?
            .ok_or_else(|| Error::Invalid { path: route })?;
        writer.write(
            &routes::comparison_snapshot(ReviewSide::Before, &path),
            &bytes,
        )?;
    }
    Ok(())
}

pub(crate) fn compare<T>(result: mokly_compare::error::Result<T>) -> Result<T> {
    match result {
        Ok(value) => Ok(value),
        Err(mokly_compare::error::Error::Graph { source }) => graph(Err(source)),
        Err(source) => Err(InternalError::Comparison {
            source: Box::new(source),
        }
        .into()),
    }
}
