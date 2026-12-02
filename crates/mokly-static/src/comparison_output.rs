//! Install one immutable comparison generation before the deployment identity is fixed.

use std::collections::BTreeMap;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::{projection_index, projection_removed, projection_workspace};
use mokly_model::nullable::Nullable;
use mokly_model::output::artifact::File;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::routes;
use mokly_model::{detail_encoding, namespace};

use crate::comparison_facts::DocumentFacts;
use crate::comparison_files::{compare, write_before};
use crate::error::Result;
use crate::identity;
use crate::stage_writer::{PendingComparison, StageWriter};

#[tracing::instrument(name = "review.capture", skip_all, err)]
pub(crate) fn append(
    result: &ComparisonResult,
    index: &mut CatalogueReadModel,
    current_details: &mut BTreeMap<String, EntryDetail>,
    output: &mut StageWriter,
    stub: &[u8],
    config_path: &str,
    viewer: &[File],
) -> Result<()> {
    let state = projection_index::publication(config_path.into(), &result.snapshot.base_ref);
    let historical = projection_index::base_index(result, &state);
    let mut details = compare(projection_removed::details(result, &historical))?;
    projection_removed::workspaces(&mut details);
    let mut pending = output.comparison()?;
    write_before(
        result.before.as_ref(),
        result.after.as_ref(),
        &DocumentFacts::new(result),
        current_details,
        &details,
        &mut pending,
    )?;
    faces(viewer, &mut pending)?;
    for preview in projection_removed::previews(result) {
        pending.write(
            &routes::comparison_preview(&preview.path),
            &identity::json(&preview),
        )?;
    }
    compare(projection_workspace::apply(&mut details, result))?;
    for (path, detail) in &mut details {
        let encoded = identity::encoded_detail(detail_encoding::historical(detail))?;
        pending.write(&format!("entries/{path}.json"), &encoded.bytes)?;
        detail.detail_id = encoded.detail_id;
    }
    let prefix = pending.finish()?;
    for mut record in projection_removed::records(result, historical) {
        let path = record.entry.path();
        output.write(&format!("view/{path}/index.html"), stub)?;
        if let Some(detail) = details.get(path) {
            record.entry.set_detail_id(&detail.detail_id);
        }
        index.removed_entries.push(record);
    }
    index.comparison_url = Nullable(Some(prefix));
    Ok(())
}

/// Copy each viewer face that the output delivers into the generation, with its
/// exact bytes, so that the unchanged relative face address of a snapshot document
/// resolves inside the generation. The copies join the generation's digest.
fn faces(viewer: &[File], writer: &mut PendingComparison<'_>) -> Result<()> {
    for face in namespace::FONT_FACES {
        let delivered = namespace::viewer(face);
        if let Some(file) = viewer.iter().find(|file| file.path == delivered) {
            writer.write(&namespace::snapshot_viewer(face), &file.bytes)?;
        }
    }
    Ok(())
}
