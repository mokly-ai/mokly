//! Write the base documents and closure at their unchanged relative addresses.

use std::collections::BTreeMap;

use mokly_graph::error::GraphError;
use mokly_graph::types::{DocumentPlan, RenderGeneration};
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::public_index::True;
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

/// Write every before document and resource, marking current views with equal bytes.
pub(crate) fn write_before(
    generation: &dyn RenderGeneration,
    head: &dyn RenderGeneration,
    details: &mut BTreeMap<String, EntryDetailV4>,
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
        mark_same_document(generation, head, details, plan, &artifact.bytes)?;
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

fn mark_same_document(
    before: &dyn RenderGeneration,
    head: &dyn RenderGeneration,
    details: &mut BTreeMap<String, EntryDetailV4>,
    plan: &DocumentPlan,
    before_bytes: &[u8],
) -> Result<()> {
    let Some(viewport) = plan.viewport else {
        return Ok(());
    };
    let path = &before.catalogue().model.entries[plan.entry].metadata.path;
    let Some(detail) = details.get_mut(path) else {
        return Ok(());
    };
    if !detail
        .before
        .as_ref()
        .is_some_and(|before| before.path == detail.entry.path)
    {
        return Ok(());
    }
    if let Some(view) = detail
        .views
        .iter_mut()
        .find(|view| view.viewport == viewport && view.color_scheme == plan.color_scheme)
        && head.plans().contains_key(&plan.route)
        && graph(head.render(&plan.route))?.bytes == before_bytes
    {
        view.same_document = Some(True);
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
