//! Bounded statements for reserving project content and publication paths.

use std::collections::HashSet;
use std::slice::Chunks;

use diesel::prelude::*;
use diesel::sql_types::{self, Array, BigInt, Nullable, Text, Timestamptz};
use mkc_domain::blob::BlobHash;
use mkc_domain::ids::ProjectId;
use mkc_store_interface::blob::{Blob, PublicationFile};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};

use crate::blob_rows::BlobRow;

const CHUNK_SIZE: usize = 1_000;

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/blob_reservation] duplicate blob {hash} for project {project}")]
struct DuplicateBlob {
    project: ProjectId,
    hash: BlobHash,
}

/// Read a project's rows from the transaction snapshot.
pub(super) fn project_blobs(
    connection: &mut PgConnection,
    project: ProjectId,
    hashes: &[BlobHash],
) -> Result<Vec<Blob>> {
    let mut hashes: Vec<_> = {
        let mut seen = HashSet::with_capacity(hashes.len());
        hashes
            .iter()
            .map(BlobHash::as_str)
            .filter(|hash| seen.insert(*hash))
            .collect()
    };

    let mut blobs = Vec::new();
    for chunk in ordered_chunks(&mut hashes, |&hash| hash) {
        let rows = diesel::sql_query(
            r#"SELECT b.project_id, b.hash, b.incarnation, b.size, b.content_type,
                      b.ref_count, b.deleting, b.unreferenced_at, b.stored_at
               FROM blobs b WHERE b.project_id = $1 AND b.hash = ANY($2)
               ORDER BY b.hash COLLATE "C""#,
        )
        .bind::<sql_types::Uuid, _>(project.0)
        .bind::<Array<Text>, _>(chunk)
        .load::<BlobRow>(connection)
        .context("read project blob reservation snapshot")?;
        for row in rows {
            blobs.push(row.dto()?);
        }
    }
    Ok(blobs)
}

/// Insert or lock the requested blob rows in canonical order.
/// Postgres checks each conflict against the serializable snapshot before
/// `WHERE false` suppresses the update.
pub(super) fn reserve_blobs(connection: &mut PgConnection, blobs: &[Blob]) -> Result<()> {
    let mut seen = HashSet::with_capacity(blobs.len());
    let mut rows = Vec::with_capacity(blobs.len());
    for blob in blobs {
        if !seen.insert(blob_order(blob)) {
            return Err(Error::internal(DuplicateBlob {
                project: blob.project_id,
                hash: blob.key.hash.clone(),
            }));
        }
        rows.push(blob);
    }

    for chunk in ordered_chunks(&mut rows, |&row| blob_order(row)) {
        let projects: Vec<_> = chunk.iter().map(|row| row.project_id.0).collect();
        let hashes: Vec<_> = chunk.iter().map(|row| row.key.hash.as_str()).collect();
        let incarnations: Vec<_> = chunk.iter().map(|row| row.key.incarnation).collect();
        let sizes: Vec<_> = chunk.iter().map(|row| row.size).collect();
        let content_types: Vec<_> = chunk.iter().map(|row| row.content_type.as_str()).collect();
        let unreferenced: Vec<_> = chunk.iter().map(|row| row.unreferenced_at).collect();
        diesel::sql_query(
            r#"INSERT INTO blobs (project_id, hash, incarnation, size, content_type,
                                  ref_count, deleting, unreferenced_at, stored_at)
               SELECT input.project_id, input.hash, input.incarnation, input.size,
                      input.content_type, 0, false, input.unreferenced_at, NULL
               FROM unnest($1::uuid[], $2::text[], $3::uuid[], $4::bigint[], $5::text[], $6::timestamptz[])
                 AS input(project_id, hash, incarnation, size, content_type, unreferenced_at)
               ORDER BY input.project_id, input.hash COLLATE "C"
               ON CONFLICT (project_id, hash) DO UPDATE SET size = blobs.size WHERE false"#,
        )
        .bind::<Array<sql_types::Uuid>, _>(projects)
        .bind::<Array<Text>, _>(hashes)
        .bind::<Array<sql_types::Uuid>, _>(incarnations)
        .bind::<Array<BigInt>, _>(sizes)
        .bind::<Array<Text>, _>(content_types)
        .bind::<Array<Nullable<Timestamptz>>, _>(unreferenced)
        .execute(connection)
        .context("insert or lock project blobs in canonical order")?;
    }
    Ok(())
}

fn blob_order(blob: &Blob) -> (ProjectId, &BlobHash) {
    (blob.project_id, &blob.key.hash)
}

/// Insert the paths that reference the reserved blob rows.
pub(super) fn insert_publication_files(
    connection: &mut PgConnection,
    files: &[PublicationFile],
) -> Result<()> {
    let mut files: Vec<_> = files.iter().collect();
    let chunks = ordered_chunks(&mut files, |&file| {
        (file.project_id, &file.key.hash, file.path.as_str())
    });
    for chunk in chunks {
        let publications: Vec<_> = chunk.iter().map(|file| file.publication_id.0).collect();
        let projects: Vec<_> = chunk.iter().map(|file| file.project_id.0).collect();
        let paths: Vec<_> = chunk.iter().map(|file| file.path.as_str()).collect();
        let hashes: Vec<_> = chunk.iter().map(|file| file.key.hash.as_str()).collect();
        let content_types: Vec<_> = chunk
            .iter()
            .map(|file| file.content_type.as_str())
            .collect();
        diesel::sql_query(
            r#"INSERT INTO publication_files (publication_id, project_id, path, blob_hash, content_type)
               SELECT input.publication_id, input.project_id, input.path, input.blob_hash, input.content_type
               FROM unnest($1::uuid[], $2::uuid[], $3::text[], $4::text[], $5::text[])
                 AS input(publication_id, project_id, path, blob_hash, content_type)
               ORDER BY input.project_id, input.blob_hash COLLATE "C", input.path COLLATE "C""#,
        )
        .bind::<Array<sql_types::Uuid>, _>(publications)
        .bind::<Array<sql_types::Uuid>, _>(projects)
        .bind::<Array<Text>, _>(paths)
        .bind::<Array<Text>, _>(hashes)
        .bind::<Array<Text>, _>(content_types)
        .execute(connection)
        .context("attach reserved publication paths")?;
    }
    Ok(())
}

fn ordered_chunks<T, K: Ord>(rows: &mut [T], key: impl FnMut(&T) -> K) -> Chunks<'_, T> {
    rows.sort_unstable_by_key(key);
    rows.chunks(CHUNK_SIZE)
}
