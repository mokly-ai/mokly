//! Implementation of bounded build log queries.

use std::ops::Range;

use mkc_domain::ids::{BuildId, ProjectId};
use mkc_store_interface::build_log::{BuildLogAppend, BuildLogWindow, BuildLogs, NewBuildLogChunk};
use mkc_store_interface::error::Result;

use crate::queries::PgQueries;

impl BuildLogs for PgQueries<'_> {
    fn append_build_log(&mut self, build: BuildId, chunk: &NewBuildLogChunk) -> Result<bool> {
        Ok(self.append_log(build, chunk, None)? == BuildLogAppend::Appended)
    }

    fn append_publish_log(
        &mut self,
        build: BuildId,
        chunk: &NewBuildLogChunk,
        file_offsets: Range<u64>,
    ) -> Result<BuildLogAppend> {
        self.append_log(build, chunk, Some(file_offsets))
    }

    fn build_log(
        &mut self,
        project: ProjectId,
        build: BuildId,
        after: i64,
        limit: i64,
    ) -> Result<Option<BuildLogWindow>> {
        self.read_log(project, build, after, limit)
    }
}
