//! Deployment identity includes exact bytes with only top-level id fields zeroed.

use std::collections::BTreeMap;

use mokly_model::canonical;
use mokly_model::namespace::viewer;
use mokly_model::output::validation::{INDEX, digest};
use mokly_model::projection;
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::public_index::CatalogueReadModel;
use serde::Serialize;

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
pub(crate) fn finalize(
    index: &mut CatalogueReadModel,
    details: &mut BTreeMap<String, EntryDetailV4>,
    writer: &mut StageWriter,
) -> Result<()> {
    for detail in details.values_mut() {
        detail.detail_id = detail_id(detail);
    }
    projection::set_detail_ids(index, details);
    index.deployment_id = "0".repeat(64);
    for (path, detail) in details {
        let bytes = tracing::info_span!("detail.build").in_scope(|| json(detail));
        writer.write(&viewer(&format!("entries/{path}.json")), &bytes)?;
    }
    let index_digest = digest(&json(index));
    index.deployment_id = digest_paths(
        writer
            .entries()
            .iter()
            .map(|entry| (entry.path.as_str(), entry.sha256.as_str()))
            .chain([(INDEX, index_digest.as_str())]),
    );
    writer.write(INDEX, &json(index))
}

pub(crate) fn digest_paths<'a>(hashes: impl IntoIterator<Item = (&'a str, &'a str)>) -> String {
    let mut hashes: Vec<_> = hashes.into_iter().collect();
    hashes.sort_by(|a, b| canonical::compare_utf16(a.0, b.0));
    digest(&json(&hashes))
}
