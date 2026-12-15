//! Encode the removed details and previews without capturing snapshot documents.

use std::collections::BTreeMap;

use mokly_compare::{projection_index, projection_removed, projection_workspace};
use mokly_model::detail_encoding;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::routes;

use crate::assets::File;
use crate::changes::Accepted;
use crate::detail_encoding::json_file;
use crate::error::{Result, ServerError};
use crate::snapshot::{Snapshot, encode};

pub(crate) fn base(accepted: &Accepted, current: &Snapshot) -> CatalogueReadModel {
    let result = &accepted.result;
    let state =
        projection_index::publication(current.config_path.clone(), &result.snapshot.base_ref);
    projection_index::base_index(result, &state)
}

pub(crate) struct Metadata {
    pub(crate) files: BTreeMap<String, File>,
    pub(crate) detail_ids: BTreeMap<String, String>,
}

pub(crate) fn prepare(accepted: &Accepted, current: &Snapshot) -> Result<Metadata> {
    let result = &accepted.result;
    let historical = base(accepted, current);
    let mut details = compared(projection_removed::details(result, &historical))?;
    projection_removed::workspaces(&mut details);
    compared(projection_workspace::apply(&mut details, result))?;
    let mut files = BTreeMap::new();
    let mut detail_ids = BTreeMap::new();
    for (path, detail) in details {
        let encoded = detail_encoding::historical(&detail)?;
        files.insert(format!("entries/{path}.json"), json_file(encoded.bytes));
        detail_ids.insert(path, encoded.detail_id);
    }
    for preview in projection_removed::previews(result) {
        files.insert(routes::comparison_preview(&preview.path), encode(&preview));
    }
    Ok(Metadata { files, detail_ids })
}

pub(crate) fn compared<T>(result: mokly_compare::error::Result<T>) -> Result<T> {
    match result {
        Ok(value) => Ok(value),
        Err(source) => Err(ServerError::Comparison {
            source: Box::new(source),
        }),
    }
}

#[cfg(test)]
#[path = "_tests_/comparison_metadata_tests.rs"]
mod comparison_metadata_tests;
