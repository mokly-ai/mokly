//! Deployment identity includes exact bytes with only top-level id fields zeroed.

use std::collections::BTreeMap;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_model::canonical;
use mokly_model::detail_encoding::{self, EncodeError, FAMILY_SIZE_WARNING, FamilyOutput};
use mokly_model::namespace::viewer;
use mokly_model::output::validation::{INDEX, digest};
use mokly_model::projection;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;
use serde::Serialize;

use crate::error::{Error, InternalError, Result};
use crate::stage_writer::StageWriter;

pub(crate) fn json(value: &impl Serialize) -> Vec<u8> {
    canonical::to_string(value)
        .expect("The private static encoder receives only Mokly JSON shapes with string map keys")
        .into_bytes()
}

/// Stamp one deterministic identity before ownership or publication metadata is added.
pub(crate) fn finalize(
    index: &mut CatalogueReadModel,
    details: &BTreeMap<String, EntryDetail>,
    writer: &mut StageWriter,
    warnings: &dyn Fn(Warning),
) -> Result<()> {
    let mut ids = BTreeMap::new();
    for (path, members) in projection::families(index) {
        let entries = members
            .iter()
            .map(|member| {
                details
                    .get(*member)
                    .ok_or_else(|| InternalError::MissingDetail {
                        path: (*member).to_owned(),
                    })
            })
            .collect::<std::result::Result<Vec<_>, _>>()?;
        let encoded = tracing::info_span!("detail.build").in_scope(|| {
            detail_encoding::family(&entries, FamilyOutput::Build, &|path| {
                warnings(Warning {
                    code: "detail-size",
                    subject: WarningSubject::Entry(path.to_owned()),
                    message: FAMILY_SIZE_WARNING.into(),
                });
            })
        });
        let encoded = encoded_detail(encoded)?;
        writer.write(&viewer(&format!("entries/{path}.json")), &encoded.bytes)?;
        ids.insert(path.to_owned(), encoded.detail_id);
    }
    projection::set_detail_ids(index, &ids);
    index.deployment_id = "0".repeat(64);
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

pub(crate) fn encoded_detail(
    result: std::result::Result<detail_encoding::EncodedDetail, EncodeError>,
) -> Result<detail_encoding::EncodedDetail> {
    match result {
        Ok(encoded) => Ok(encoded),
        Err(source @ EncodeError::TooLarge { .. }) => Err(Error::FamilyTooLarge { source }),
        Err(source) => Err(InternalError::Detail { source }.into()),
    }
}
