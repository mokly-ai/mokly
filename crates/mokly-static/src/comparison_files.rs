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
/// document. It reads an equal document in the first pass only when the document holds
/// an element that loads another document or a `base` element, the markup that the scan
/// reads. It leaves the other equal documents unread until the public files are written,
/// then renders one when another before document or a copied public file embeds it, or
/// when the scan requires keeping all before documents.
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
    let mut research = std::collections::BTreeMap::<String, u64>::new();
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
        *research
            .entry(format!(
                "equal={equal} fact_same={} embed={} has_detail={} detail_before={}",
                fact.same_document,
                fact.before_embed_markup,
                details.contains_key(&entry.metadata.path),
                details
                    .get(&entry.metadata.path)
                    .is_some_and(|detail| detail.before.is_some())
            ))
            .or_default() += 1;
        if equal && !fact.before_embed_markup {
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
        embedded.collect_file(&route, &bytes);
        writer.write(
            &routes::comparison_snapshot(ReviewSide::Before, &path),
            &bytes,
        )?;
    }
    embedded.check_resources(&resources);
    mokly_graph::research_dump::write(
        "writebefore",
        &serde_json::json!({
            "decisions": research,
            "retainAll": embedded.research_retain_all(),
            "unmatched": embedded.research_unmatched(),
        }),
    );
    deferred.write_embedded(generation, &embedded, writer)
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
        Err(source) => Err(InternalError::Comparison {
            source: Box::new(source),
        }
        .into()),
    }
}
