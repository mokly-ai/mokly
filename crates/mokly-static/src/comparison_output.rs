//! Install one immutable comparison generation before the deployment identity is fixed.

use std::collections::BTreeMap;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::{projection_index, projection_removed, projection_workspace};
use mokly_model::detail_encoding;
use mokly_model::namespace;
use mokly_model::nullable::Nullable;
use mokly_model::output::artifact::File;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::routes;

use crate::comparison_files::compare;
use crate::comparison_pass_files::BeforeFiles;
use crate::error::Result;
use crate::identity;
use crate::stage_writer::{PendingComparison, StageWriter};

pub(crate) struct Output<'a> {
    pub(crate) index: &'a mut CatalogueReadModel,
    pub(crate) current_details: &'a mut BTreeMap<String, EntryDetail>,
    pub(crate) stage: &'a mut StageWriter,
    pub(crate) stub: &'a [u8],
    pub(crate) config_path: &'a str,
    pub(crate) viewer: &'a [File],
}

impl Output<'_> {
    #[tracing::instrument(name = "review.capture", skip_all, err)]
    pub(crate) fn append(self, result: &ComparisonResult, before: BeforeFiles) -> Result<()> {
        let state =
            projection_index::publication(self.config_path.into(), &result.snapshot.base_ref);
        let historical = projection_index::base_index(result, &state);
        let mut details = compare(projection_removed::details_from_usage(
            result,
            &historical,
            &before.usage,
        ))?;
        projection_removed::workspaces(&mut details);
        compare(
            projection_workspace::WorkspaceProjection::with_before_usage(result, &before.usage)
                .apply(&mut details),
        )?;
        let mut pending = before.close(result, self.current_details, &details)?;
        faces(self.viewer, &mut pending)?;
        for preview in projection_removed::previews(result) {
            pending.write(
                &routes::comparison_preview(&preview.path),
                &identity::json(&preview),
            )?;
        }
        for (path, detail) in &mut details {
            let encoded = identity::encoded_detail(detail_encoding::historical(detail))?;
            detail.detail_id = encoded.detail_id;
            pending.write(&format!("entries/{path}.json"), &encoded.bytes)?;
        }
        let prefix = pending.finish()?;
        for mut record in projection_removed::records(result, historical) {
            let path = record.entry.path();
            self.stage
                .write(&format!("view/{path}/index.html"), self.stub)?;
            if let Some(detail) = details.get(path) {
                record.entry.set_detail_id(&detail.detail_id);
            }
            self.index.removed_entries.push(record);
        }
        self.index.comparison_url = Nullable(Some(prefix));
        Ok(())
    }
}

/// Copy each viewer face that the output delivers into the generation, with its
/// exact bytes, so that the unchanged relative face address of a snapshot document
/// resolves inside the generation. The copies join the generation's digest.
fn faces(viewer: &[File], writer: &mut PendingComparison) -> Result<()> {
    for face in namespace::FONT_FACES {
        let delivered = namespace::viewer(face);
        if let Some(file) = viewer.iter().find(|file| file.path == delivered) {
            writer.write(&namespace::snapshot_viewer(face), &file.bytes)?;
        }
    }
    Ok(())
}
