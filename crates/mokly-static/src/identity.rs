//! Deployment identity includes exact bytes with only top-level id fields zeroed.

use std::collections::BTreeMap;

use mokly_graph::types::RenderGeneration;
use mokly_model::canonical;
use mokly_model::output::validation::{INDEX, digest};
use mokly_model::projection;
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::public_index::CatalogueReadModel;
use serde::Serialize;

use crate::detail_files;
use crate::error::Result;
use crate::stage_writer::StageWriter;

pub(crate) fn json(value: &impl Serialize) -> Vec<u8> {
    canonical::to_string(value)
        .expect("The private static encoder receives only Mokly JSON shapes with string map keys")
        .into_bytes()
}

pub(crate) fn detail_id(detail: &EntryDetailV4) -> String {
    canonical::detail_id(detail)
        .expect("EntryDetailV4 has only typed JSON fields and string map keys")
}

/// Stamp one deterministic identity before ownership or publication metadata is added.
/// The generation's workers encode the entry details, and this thread writes them in
/// path order before the index.
pub(crate) fn finalize(
    index: &mut CatalogueReadModel,
    details: &mut BTreeMap<String, EntryDetailV4>,
    writer: &mut StageWriter,
    generation: &dyn RenderGeneration,
) -> Result<()> {
    detail_files::write(generation, details, writer)?;
    projection::set_detail_ids(index, details);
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
