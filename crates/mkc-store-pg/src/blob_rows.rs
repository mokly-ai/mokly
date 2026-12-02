//! Row mappings for project blobs and their publication paths.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::publication::blobs;
use mkc_domain::blob::BlobKey;
use mkc_store_interface::blob::{Blob, PublicationFile};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

/// Stored content for one project and hash.
#[derive(Queryable, QueryableByName, Selectable)]
#[diesel(table_name = blobs)]
pub(super) struct BlobRow {
    project_id: Uuid,
    hash: String,
    incarnation: Uuid,
    size: i64,
    content_type: String,
    ref_count: i64,
    deleting: bool,
    unreferenced_at: Option<DateTime<Utc>>,
    stored_at: Option<DateTime<Utc>>,
}

impl BlobRow {
    /// Decode the persisted hash and return the store record.
    pub(super) fn dto(self) -> Result<Blob> {
        Ok(Blob {
            project_id: self.project_id.into(),
            key: BlobKey {
                hash: self.hash.parse().context("decode stored blob hash")?,
                incarnation: self.incarnation,
            },
            size: self.size,
            content_type: self.content_type,
            ref_count: self.ref_count,
            deleting: self.deleting,
            unreferenced_at: self.unreferenced_at,
            stored_at: self.stored_at,
        })
    }
}

/// Path metadata joined to its current blob incarnation and size.
pub(super) type FileRow = (Uuid, Uuid, String, String, String, Uuid, i64);

/// Decode an indexed path and its current blob key.
pub(super) fn file_dto(row: FileRow) -> Result<PublicationFile> {
    Ok(PublicationFile {
        publication_id: row.0.into(),
        project_id: row.1.into(),
        path: row.2,
        key: BlobKey {
            hash: row.3.parse().context("decode indexed blob hash")?,
            incarnation: row.5,
        },
        content_type: row.4,
        size: row.6,
    })
}
