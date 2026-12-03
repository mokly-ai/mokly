//! Fixed records and independent table reads for batch reservation tests.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::publication::blobs;
use mkc_domain::blob::{BlobHash, BlobKey};
use mkc_domain::ids::ProjectId;
use mkc_store_interface::blob::Blob;
use uuid::Uuid;

pub(super) fn timestamp() -> DateTime<Utc> {
    "2026-09-16T12:00:00Z".parse().unwrap()
}

pub(super) fn hash(index: usize) -> BlobHash {
    format!("{index:064x}").parse().unwrap()
}

pub(super) fn blob(project_id: ProjectId, index: usize) -> Blob {
    Blob {
        project_id,
        key: BlobKey {
            hash: hash(index),
            incarnation: Uuid::from_u128(index as u128 + 1),
        },
        size: index as i64 + 16,
        content_type: "application/octet-stream".into(),
        ref_count: 0,
        deleting: false,
        unreferenced_at: Some(timestamp()),
        stored_at: None,
    }
}

pub(super) fn insert_blob(connection: &mut PgConnection, blob: &Blob) -> QueryResult<usize> {
    diesel::insert_into(blobs::table)
        .values((
            blobs::project_id.eq(blob.project_id.0),
            blobs::hash.eq(blob.key.hash.as_str()),
            blobs::incarnation.eq(blob.key.incarnation),
            blobs::size.eq(blob.size),
            blobs::content_type.eq(&blob.content_type),
            blobs::ref_count.eq(blob.ref_count),
            blobs::deleting.eq(blob.deleting),
            blobs::unreferenced_at.eq(blob.unreferenced_at),
            blobs::stored_at.eq(blob.stored_at),
        ))
        .execute(connection)
}

type BlobRecord = (
    Uuid,
    String,
    Uuid,
    i64,
    String,
    i64,
    bool,
    Option<DateTime<Utc>>,
    Option<DateTime<Utc>>,
);

pub(super) fn blob_record(blob: &Blob) -> BlobRecord {
    (
        blob.project_id.0,
        blob.key.hash.to_string(),
        blob.key.incarnation,
        blob.size,
        blob.content_type.clone(),
        blob.ref_count,
        blob.deleting,
        blob.unreferenced_at,
        blob.stored_at,
    )
}

pub(super) fn stored_blobs(connection: &mut PgConnection) -> Vec<BlobRecord> {
    let mut rows = blobs::table
        .select((
            blobs::project_id,
            blobs::hash,
            blobs::incarnation,
            blobs::size,
            blobs::content_type,
            blobs::ref_count,
            blobs::deleting,
            blobs::unreferenced_at,
            blobs::stored_at,
        ))
        .load::<BlobRecord>(connection)
        .unwrap();
    rows.sort_by(|left, right| (left.0, &left.1).cmp(&(right.0, &right.1)));
    rows
}
