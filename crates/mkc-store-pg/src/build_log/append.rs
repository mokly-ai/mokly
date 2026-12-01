//! Atomic sequence allocation and byte-exact retained head with a rolling tail.

use std::ops::Range;

use diesel::prelude::*;
use diesel::sql_types::{BigInt, Binary, Nullable, Text, Timestamptz, Uuid as SqlUuid};
use mkc_db::schema::build::builds;
use mkc_domain::ids::BuildId;
use mkc_store_interface::build_log::{BuildLogAppend, NewBuildLogChunk};
use mkc_store_interface::build_state::{BuildStep, BuildStream};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};

use crate::build::row::Row;
use crate::queries::PgQueries;

use super::row::ByteCount;

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/build_log] log chunk must contain 1 through 65536 bytes")]
struct InvalidChunk;

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/build_log] publish file range must advance one output stream")]
struct InvalidPublishRange;

impl PgQueries<'_> {
    pub(super) fn append_log(
        &mut self,
        id: BuildId,
        chunk: &NewBuildLogChunk,
        file_offsets: Option<Range<u64>>,
    ) -> Result<BuildLogAppend> {
        if chunk.bytes.is_empty() || chunk.bytes.len() > 65_536 {
            return Err(Error::internal(InvalidChunk));
        }
        let (start, end) = encode_offsets(chunk, file_offsets)?;
        let row = builds::table
            .find(id.0)
            .filter(builds::attempt_operation_id.eq(chunk.attempt_operation_id))
            .select(Row::as_select())
            .for_update()
            .first::<Row>(self.connection)
            .optional()
            .context("lock log append at its attempt operation")?;
        let Some(row) = row else {
            return Ok(BuildLogAppend::AttemptMismatch);
        };
        let head_bytes = diesel::sql_query(
            "SELECT COALESCE(sum(octet_length(bytes)), 0)::bigint AS bytes
            FROM build_log_chunks WHERE build_id = $1 AND sequence <= $2",
        )
        .bind::<SqlUuid, _>(id.0)
        .bind::<BigInt, _>(row.log_head_sequence)
        .get_result::<ByteCount>(self.connection)
        .context("read retained log head size")?
        .bytes;
        let size = i64::try_from(chunk.bytes.len()).context("encode log chunk size")?;
        let split = usize::try_from((262_144 - head_bytes).clamp(0, size))
            .context("encode retained head split")?;
        let (head, tail) = chunk.bytes.split_at(split);
        let appended = diesel::sql_query(include_str!("append.sql"))
            .bind::<SqlUuid, _>(id.0)
            .bind::<SqlUuid, _>(chunk.attempt_operation_id)
            .bind::<Nullable<Text>, _>(chunk.step.map(|step| step.as_str()))
            .bind::<Text, _>(chunk.stream.as_str())
            .bind::<Binary, _>(head)
            .bind::<Binary, _>(tail)
            .bind::<Timestamptz, _>(chunk.created_at)
            .bind::<Nullable<BigInt>, _>(start)
            .bind::<Nullable<BigInt>, _>(end)
            .execute(self.connection)
            .context("append redacted bytes and advance the stream offset")?;
        if appended == 0 {
            let offset = match chunk.stream {
                BuildStream::Stdout => row.publish_stdout_offset,
                BuildStream::Stderr => row.publish_stderr_offset,
                BuildStream::System => None,
            };
            let current_offset = u64::try_from(offset.unwrap_or_default())
                .context("decode current publish offset")?;
            return Ok(BuildLogAppend::OffsetMismatch { current_offset });
        }
        let head_sequence = if head.is_empty() {
            row.log_head_sequence
        } else {
            row.log_sequence + 1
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
        Ok(BuildLogAppend::Appended)
    }
}

fn encode_offsets(
    chunk: &NewBuildLogChunk,
    file_offsets: Option<Range<u64>>,
) -> Result<(Option<i64>, Option<i64>)> {
    let Some(offsets) = file_offsets else {
        return Ok((None, None));
    };
    if offsets.is_empty()
        || chunk.step != Some(BuildStep::Publish)
        || chunk.stream == BuildStream::System
    {
        return Err(Error::internal(InvalidPublishRange));
    }
    let start = i64::try_from(offsets.start).context("encode publish range start")?;
    let end = i64::try_from(offsets.end).context("encode publish range end")?;
    Ok((Some(start), Some(end)))
}
