//! Shared member layout and typed entries of a current family.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_model::namespace::viewer;
use mokly_model::projection;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;

use crate::error::{InternalError, Result};
use crate::revision_file::RevisionFile;
use crate::snapshot::Snapshot;

pub(crate) type Family = Vec<Arc<EntryDetail>>;
pub(crate) type Layout = BTreeMap<String, Vec<String>>;

pub(crate) fn layout(index: &CatalogueReadModel) -> Layout {
    projection::families(index)
        .into_iter()
        .map(|(path, members)| {
            (
                path.to_owned(),
                members.into_iter().map(str::to_owned).collect(),
            )
        })
        .collect()
}

pub(crate) fn route(path: &str) -> String {
    viewer(&format!("entries/{path}.json"))
}

pub(crate) fn members(
    paths: &[String],
    details: &BTreeMap<String, Arc<EntryDetail>>,
) -> Result<Family> {
    paths
        .iter()
        .map(|path| {
            details
                .get(path)
                .cloned()
                .ok_or_else(|| InternalError::MissingDetail { path: path.clone() }.into())
        })
        .collect()
}

pub(crate) fn previous<'a>(
    snapshot: &'a Snapshot,
    layout: &Layout,
    path: &str,
    route: &str,
) -> Result<Option<(Family, &'a RevisionFile)>> {
    match layout.get(path).zip(snapshot.files.get(route)) {
        Some((paths, file)) => Ok(Some((members(paths, &snapshot.details)?, file))),
        None => Ok(None),
    }
}

pub(crate) fn install(
    index: &mut CatalogueReadModel,
    details: &mut BTreeMap<String, Arc<EntryDetail>>,
    path: &str,
    members: Family,
) -> Result<()> {
    let parent = members
        .first()
        .ok_or_else(|| InternalError::MissingDetail {
            path: path.to_owned(),
        })?;
    projection::set_detail_id(index, path, &parent.detail_id);
    details.extend(
        members
            .into_iter()
            .map(|member| (member.entry.path.clone(), member)),
    );
    Ok(())
}
