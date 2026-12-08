//! Write the document of each head view, and attach the usage of each written view to its
//! entry detail.

use std::collections::BTreeMap;

use mokly_graph::cache::Artifact;
use mokly_graph::types::{DocumentPlan, RenderGeneration};
use mokly_model::catalogue::CatalogueModel;
use mokly_model::namespace;
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::usage::CatalogueUsage;

use crate::error::{Error, InternalError, Result};
use crate::frame_probe;
use crate::stage_writer::StageWriter;

pub(crate) fn write_document<'a>(
    writer: &StageWriter,
    route: &str,
    artifact: &'a Artifact,
) -> Result<&'a CatalogueUsage> {
    let document = artifact
        .document
        .as_ref()
        .ok_or_else(|| Error::Invalid { path: route.into() })?;
    writer.write_file(
        &namespace::generated(route),
        &frame_probe::inject(document, route)?,
    )?;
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
