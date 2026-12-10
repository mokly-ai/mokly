//! Deployment identity includes exact bytes with only top-level id fields zeroed.

use std::collections::BTreeMap;

use mokly_catalogue::diagnostic::Warning;
use mokly_graph::types::RenderGeneration;
use mokly_model::canonical;
use mokly_model::detail_encoding::{self, EncodeError};
use mokly_model::output::validation::{INDEX, digest};
use mokly_model::projection;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;
use serde::Serialize;

use crate::detail_files;
use crate::error::{Error, InternalError, Result};
use crate::stage_writer::StageWriter;

pub(crate) fn json(value: &impl Serialize) -> Vec<u8> {
    canonical::to_string(value)
        .expect("The private static encoder receives only Mokly JSON shapes with string map keys")
        .into_bytes()
}

/// Stamp deterministic identities before ownership or publication metadata is added.
/// The generation's workers encode the family detail files, and this thread writes them
/// in path order before the index. The index records the content id of each family file
/// and the deployment id.
pub(crate) fn finalize(
    index: &mut CatalogueReadModel,
    details: &BTreeMap<String, EntryDetail>,
    writer: &mut StageWriter,
    generation: &dyn RenderGeneration,
    warnings: &dyn Fn(Warning),
) -> Result<()> {
    let ids = detail_files::write(generation, index, details, writer, warnings)?;
    projection::set_detail_ids(index, &ids);
    index.deployment_id = "0".repeat(64);
    let index_digest = digest(&json(index));
    index.deployment_id = writer.deployment_id(&index_digest);
    writer.write(INDEX, &json(index))
}

pub(crate) fn digest_paths<'a>(hashes: impl IntoIterator<Item = (&'a str, &'a str)>) -> String {
    let mut hashes: Vec<_> = hashes.into_iter().collect();
    hashes.sort_by(|a, b| canonical::compare_utf16(a.0, b.0));
    digest(&json(&hashes))
}

pub(crate) fn encoded_detail(
    result: std::result::Result<detail_encoding::EncodedDetail, EncodeError>,
) -> Result<detail_encoding::EncodedDetail> {
    match result {
        Ok(encoded) => Ok(encoded),
        Err(source @ EncodeError::TooLarge { .. }) => Err(Error::FamilyTooLarge { source }),
        Err(source) => Err(InternalError::Detail { source }.into()),
    }
}
