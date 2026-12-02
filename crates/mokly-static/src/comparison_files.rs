//! Write the before documents and closure at their unchanged relative addresses.

use std::collections::BTreeMap;

use mokly_graph::error::GraphError;
use mokly_graph::types::{DocumentPlan, RenderGeneration};
use mokly_model::catalogue::ModelEntry;
use mokly_model::namespace;
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::public_index::True;
use mokly_model::review_affected::ReviewSide;
use mokly_model::routes;

use crate::comparison_embeds::EmbeddedDocuments;
use crate::comparison_facts::DocumentFacts;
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

/// Write before resources and the documents that differ or have a before-side reader.
/// The comparison's facts decide which documents are equal, so the writer reads no head
/// document. It reads an equal document only in two cases: the document holds an element
/// that loads another document, or another before document or a copied public file embeds
/// it. An equal document without such an element stays unread until the public files are
/// written, and the writer then renders it only when a reader embeds it.
pub(crate) fn write_before(
    generation: &dyn RenderGeneration,
    head: &dyn RenderGeneration,
    facts: &DocumentFacts<'_>,
    details: &mut BTreeMap<String, EntryDetailV4>,
    removed: &BTreeMap<String, EntryDetailV4>,
    writer: &mut PendingComparison<'_>,
) -> Result<()> {
    let plans = generation.plans();
    let mut embedded = EmbeddedDocuments::new(plans);
    let mut deferred = writer.deferred_documents();
    for plan in plans.values() {
        writer.checkpoint()?;
        let entry = &generation.catalogue().model.entries[plan.entry];
        let fact = facts.of(&plan.route);
        let equal = !removed.contains_key(&entry.metadata.path)
            && same_document(
                head,
                entry,
                details.get_mut(&entry.metadata.path),
                plan,
                fact.same_document,
            );
        if equal && !fact.before_frames {
            deferred.defer(&plan.route);
            continue;
        }
        let artifact = graph(generation.render(&plan.route))?;
        if let Some(document) = &artifact.document {
            embedded.collect(&namespace::generated(&plan.route), &document.tree);
        }
        if equal && !embedded.contains(&plan.route) {
            deferred.save(&plan.route, &artifact.bytes)?;
        } else {
            writer.write(&generated_snapshot_path(&plan.route), &artifact.bytes)?;
        }
    }
    for route in generation.resource_routes() {
        writer.checkpoint()?;
        let path = generated_snapshot_path(&route);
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
        let Some(bytes) = graph(generation.resource_bytes(&route))? else {
            return Err(Error::Invalid { path: route });
        };
        if public_file_may_embed_documents(&path) {
            embedded.collect_html(&route, &bytes);
        }
        writer.write(
            &routes::comparison_snapshot(ReviewSide::Before, &path),
            &bytes,
        )?;
    }
    deferred.write_embedded(generation, &embedded, writer)
}

/// Scan unknown types because a static host can serve them as documents.
fn public_file_may_embed_documents(path: &str) -> bool {
    let Some(mime) = mime_guess::from_path(path).first() else {
        return true;
    };
    match mime.essence_str() {
        "image/svg+xml" => true,
        "text/css"
        | "text/plain"
        | "text/javascript"
        | "application/javascript"
        | "application/json"
        | "application/json5"
        | "application/hjson"
        | "application/vnd.ms-fontobject" => false,
        kind => {
            !matches!(mime.type_().as_str(), "image" | "audio" | "video" | "font")
                && !kind.ends_with("+json")
                && !kind.starts_with("application/font-")
                && !kind.starts_with("application/x-font-")
        }
    }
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
fn same_document(
    head: &dyn RenderGeneration,
    entry: &ModelEntry,
    detail: Option<&mut EntryDetailV4>,
    plan: &DocumentPlan,
    equal_bytes: bool,
) -> bool {
    let Some(viewport) = plan.viewport else {
        let Some(current) = head.plans().get(&plan.route) else {
            return false;
        };
        let current = &head.catalogue().model.entries[current.entry];
        return current.metadata.path == entry.metadata.path
            && current.content.kind() == entry.content.kind()
            && equal_bytes;
    };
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
    if let Some(view) = detail
        .views
        .iter_mut()
        .find(|view| view.viewport == viewport && view.color_scheme == plan.color_scheme)
        && head.plans().contains_key(&plan.route)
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
        Err(source) => Err(InternalError::Comparison {
            source: Box::new(source),
        }
        .into()),
    }
}
