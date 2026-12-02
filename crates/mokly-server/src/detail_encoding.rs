//! Encoding boundary for changed family payloads.

use std::sync::Arc;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_model::detail_encoding::{self, FAMILY_SIZE_WARNING, FamilyOutput};
use mokly_model::public_detail::EntryDetail;

use crate::assets::File;
use crate::backend::Documents;
use crate::error::{InternalError, Result};
use crate::revision_file::RevisionFile;

#[cfg_attr(test, unimock::unimock(api = DetailEncoderMock))]
pub(crate) trait DetailEncoder: Send + Sync {
    fn encode(
        &self,
        members: &mut [Arc<EntryDetail>],
        documents: &Arc<dyn Documents>,
    ) -> Result<RevisionFile>;
}

pub(crate) struct EncodedDetails;
impl DetailEncoder for EncodedDetails {
    #[tracing::instrument(name = "detail.build", skip_all)]
    fn encode(
        &self,
        members: &mut [Arc<EntryDetail>],
        documents: &Arc<dyn Documents>,
    ) -> Result<RevisionFile> {
        let entries = members.iter().map(Arc::as_ref).collect::<Vec<_>>();
        let encoded = detail_encoding::family(&entries, FamilyOutput::Serve, &|path| {
            documents.report(
                &[Warning {
                    code: "detail-size",
                    subject: WarningSubject::Entry(path.to_owned()),
                    message: FAMILY_SIZE_WARNING.into(),
                }],
                false,
            );
        })?;
        for detail in members {
            Arc::make_mut(detail)
                .detail_id
                .clone_from(&encoded.detail_id);
        }
        let revision_range = encoded
            .revision_range
            .ok_or(detail_encoding::EncodeError::Slots)?;
        Ok(RevisionFile::with_revision_range(
            json_file(encoded.bytes),
            revision_range,
        ))
    }
}

pub(crate) fn json_file(bytes: Vec<u8>) -> File {
    File {
        bytes: bytes.into(),
        content_type: "application/json; charset=utf-8".into(),
    }
}

impl From<detail_encoding::EncodeError> for crate::error::ServerError {
    fn from(source: detail_encoding::EncodeError) -> Self {
        InternalError::Detail { source }.into()
    }
}

#[cfg(test)]
#[path = "_tests_/detail_encoding_tests.rs"]
mod detail_encoding_tests;
