//! Atomic sequence allocation, a retained head of whole chunks, and a rolling tail.

use diesel::prelude::*;
use diesel::sql_types::{BigInt, Uuid as SqlUuid};
use mkc_db::schema::build::builds;
use mkc_db::schema::build_output::build_log_chunks;
use mkc_domain::ids::BuildId;
use mkc_store_interface::build_log::NewBuildLogChunk;
use mkc_store_interface::error::{Error, ErrorResultExt, Result};

use crate::build::row::Row;
use crate::queries::PgQueries;

use super::row::{ByteCount, Sequence};

const HEAD_BYTES: i64 = 262_144;

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/build_log] log chunk must contain 1 through 65536 bytes")]
struct InvalidChunk;

impl PgQueries<'_> {
    pub(super) fn append_log(&mut self, id: BuildId, chunk: &NewBuildLogChunk) -> Result<bool> {
        if chunk.bytes.is_empty() || chunk.bytes.len() > 65_536 {
            return Err(Error::internal(InvalidChunk));
        }
        let row = builds::table
            .find(id.0)
            .filter(builds::attempt_operation_id.eq(chunk.attempt_operation_id))
            .select(Row::as_select())
            .for_update()
            .first::<Row>(self.connection)
            .optional()
            .context("lock log append at its attempt operation")?;
        let Some(row) = row else {
            return Ok(false);
        };
        let size = i64::try_from(chunk.bytes.len()).context("encode log chunk size")?;
        let tail = build_log_chunks::table
            .filter(build_log_chunks::build_id.eq(id.0))
            .filter(build_log_chunks::sequence.gt(row.log_head_sequence));
        // With no tail, all retained bytes belong to the head.
        let is_head = row.log_bytes + size <= HEAD_BYTES
            && !diesel::select(diesel::dsl::exists(tail))
                .get_result::<bool>(self.connection)
                .context("check for retained log tail chunks")?;
        let sequence = diesel::sql_query(
            "UPDATE builds SET log_sequence = log_sequence + 1
            WHERE id = $1 RETURNING log_sequence",
        )
        .bind::<SqlUuid, _>(id.0)
        .get_result::<Sequence>(self.connection)
        .context("allocate permanent log sequence")?
        .log_sequence;
        diesel::insert_into(build_log_chunks::table)
            .values((
                build_log_chunks::build_id.eq(id.0),
                build_log_chunks::sequence.eq(sequence),
                build_log_chunks::attempt.eq(row.attempt),
                build_log_chunks::step.eq(chunk.step.map(|v| v.as_str())),
                build_log_chunks::stream.eq(chunk.stream.as_str()),
                build_log_chunks::bytes.eq(chunk.bytes.as_slice()),
                build_log_chunks::created_at.eq(chunk.created_at),
            ))
            .execute(self.connection)
            .context("append redacted build log bytes")?;
        let head_sequence = if is_head {
            sequence
        } else {
            row.log_head_sequence
        };
        let elided = diesel::sql_query(include_str!("elide.sql"))
            .bind::<SqlUuid, _>(id.0)
            .bind::<BigInt, _>(head_sequence)
            .get_result::<ByteCount>(self.connection)
            .context("elide oldest rolling log tail chunks")?
            .bytes;
        diesel::update(builds::table.find(id.0))
            .set((
                builds::log_head_sequence.eq(head_sequence),
                builds::log_bytes.eq(row.log_bytes + size - elided),
                builds::log_elided_bytes.eq(row.log_elided_bytes + elided),
            ))
            .execute(self.connection)
            .context("record bounded log counters")?;
        Ok(true)
    }
}
