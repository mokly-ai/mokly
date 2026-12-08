//! Write before-side resources and mark views that share their current document.

use mokly_graph::error::GraphError;
use mokly_graph::types::{DocumentPlan, RenderGeneration};
use mokly_model::catalogue::ModelEntry;
use mokly_model::namespace;
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::public_index::True;
use mokly_model::review_affected::ReviewSide;
use mokly_model::routes;

use crate::comparison_embeds::EmbeddedDocuments;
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

pub(crate) fn write_resources(
    generation: &dyn RenderGeneration,
    embedded: &mut EmbeddedDocuments,
    writer: &mut PendingComparison,
) -> Result<()> {
    let resources = generation.resource_routes();
    for route in &resources {
        writer.checkpoint()?;
        let path = generated_snapshot_path(route);
        let bytes =
            resource_bytes::generated(generation, route, &path)?.ok_or_else(|| Error::Invalid {
                path: route.clone(),
            })?;
        writer.write(&path, &bytes)?;
    }
    for path in generation.public_files() {
        writer.checkpoint()?;
        let route = format!("static/{path}");
        let Some(bytes) = graph(generation.resource_bytes(&route))? else {
            return Err(Error::Invalid { path: route });
        };
        embedded.collect_file(generation.plans(), &route, &bytes);
        writer.write(
            &routes::comparison_snapshot(ReviewSide::Before, &path),
            &bytes,
        )?;
    }
    embedded.check_resources(&resources);
    Ok(())
}

pub(crate) fn generated_snapshot_path(route: &str) -> String {
    routes::comparison_snapshot(
        ReviewSide::Before,
        &format!("{}/{route}", namespace::GENERATED_DIRECTORY),
    )
}

/// Whether the before document of `plan` repeats its current page under the
/// generation's rules, with the byte equality that the comparison proved. A
/// current view that repeats its page gets the `sameDocument` marker.
pub(crate) fn same_document(
    head: &dyn RenderGeneration,
    entry: &ModelEntry,
    detail: Option<&mut EntryDetailV4>,
    plan: &DocumentPlan,
    equal_bytes: bool,
) -> bool {
    if plan.viewport.is_none() {
        let Some(current) = head.plans().get(&plan.route) else {
            return false;
        };
        let current = &head.catalogue().model.entries[current.entry];
        return current.metadata.path == entry.metadata.path
            && current.content.kind() == entry.content.kind()
            && equal_bytes;
    }
    let Some(detail) = detail else {
        return false;
    };
    if detail.entry.kind != entry.content.kind()
        || !detail
            .before
            .as_ref()
            .is_some_and(|before| before.path == detail.entry.path)
    {
        return false;
    }
    if let Some(view) = detail.views.iter_mut().find(|view| {
        routes::view(&entry.metadata.path, view.viewport, view.color_scheme) == plan.route
    }) && head.plans().contains_key(&plan.route)
        && equal_bytes
    {
        view.same_document = Some(True);
        return true;
    }
    false
}

pub(crate) fn compare<T>(result: mokly_compare::error::Result<T>) -> Result<T> {
    match result {
        Ok(value) => Ok(value),
        Err(mokly_compare::error::Error::Graph { source }) => graph(Err(source)),
        Err(mokly_compare::error::Error::ViewOutput { source }) => match source.downcast::<Error>()
        {
            Ok(source) => Err(*source),
            Err(source) => Err(InternalError::Comparison {
                source: Box::new(mokly_compare::error::Error::ViewOutput { source }),
            }
            .into()),
        },
        Err(source) => Err(InternalError::Comparison {
            source: Box::new(source),
        }
        .into()),
    }
}
