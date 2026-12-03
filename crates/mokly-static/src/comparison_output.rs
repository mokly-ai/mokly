//! Install one immutable comparison generation before the deployment identity is fixed.

use std::collections::BTreeMap;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::{projection_index, projection_removed, projection_workspace};
use mokly_model::namespace;
use mokly_model::nullable::Nullable;
use mokly_model::output::artifact::File;
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::routes;

use crate::comparison_facts::DocumentFacts;
use crate::comparison_files::{compare, write_before};
use crate::comparison_pass_files::BeforeFiles;
use crate::error::Result;
use crate::identity;
use crate::stage_writer::{PendingComparison, StageWriter};

pub(crate) fn append(
    result: &ComparisonResult,
    index: &mut CatalogueReadModel,
    current_details: &mut BTreeMap<String, EntryDetailV4>,
    output: &mut StageWriter,
    stub: &[u8],
    config_path: &str,
    viewer: &[File],
) -> Result<()> {
    Output {
        index,
        current_details,
        stage: output,
        stub,
        config_path,
        viewer,
    }
    .append(result, None)
}

pub(crate) struct Output<'a> {
    pub(crate) index: &'a mut CatalogueReadModel,
    pub(crate) current_details: &'a mut BTreeMap<String, EntryDetailV4>,
    pub(crate) stage: &'a mut StageWriter,
    pub(crate) stub: &'a [u8],
    pub(crate) config_path: &'a str,
    pub(crate) viewer: &'a [File],
}

impl Output<'_> {
    #[tracing::instrument(name = "review.capture", skip_all, err)]
    pub(crate) fn append(
        self,
        result: &ComparisonResult,
        written: Option<BeforeFiles>,
    ) -> Result<()> {
        let state =
            projection_index::publication(self.config_path.into(), &result.snapshot.base_ref);
        let historical = projection_index::base_index(result, &state);
        let mut details = compare(match &written {
            Some(before) => {
                projection_removed::details_from_usage(result, &historical, &before.usage)
            }
            None => projection_removed::details(result, &historical),
        })?;
        projection_removed::workspaces(&mut details);
        if let Some(before) = &written {
            compare(
                projection_workspace::WorkspaceProjection::with_before_usage(result, &before.usage)
                    .apply(&mut details),
            )?;
        }
        let projected = written.is_some();
        let mut pending = match written {
            Some(before) => before.close(result, self.current_details, &details)?,
            None => {
                let mut pending = self.stage.comparison()?;
                write_before(
                    result.before.as_ref(),
                    result.after.as_ref(),
                    &DocumentFacts::new(result),
                    self.current_details,
                    &details,
                    &mut pending,
                )?;
                pending
            }
        };
        faces(self.viewer, &mut pending)?;
        for preview in projection_removed::previews(result) {
            pending.write(
                &routes::comparison_preview(&preview.path),
                &identity::json(&preview),
            )?;
        }
        if !projected {
            compare(projection_workspace::apply(&mut details, result))?;
        }
        for (path, detail) in &mut details {
            detail.detail_id = identity::detail_id(detail);
            pending.write(&format!("entries/{path}.json"), &identity::json(detail))?;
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
