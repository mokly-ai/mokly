//! The source reads of a captured tree record each first digest and node for the final recheck.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_model::output::validation::digest;
use mokly_source_interface::error;
use mokly_source_interface::read_evidence::ReadBaseline;
use mokly_source_interface::stream::SourceStream;
use mokly_source_interface::tree::{Child, Node, SourceTree};

use crate::fingerprint_observation::Observation;

use super::CapturedTree;

impl SourceTree for CapturedTree {
    fn file_object(&self, path: &Path) -> error::Result<Option<String>> {
        self.live.file_object(path)
    }
    fn observe_pinned_input(
        &self,
        path: &Path,
        name: &Path,
        baseline: &ReadBaseline,
        digest: Option<&str>,
    ) -> error::Result<()> {
        self.evidence.record_pinned(path, name, baseline, digest)
    }
    fn observe_input(&self, path: &Path, baseline: &ReadBaseline) -> error::Result<()> {
        self.evidence.record(path, baseline);
        Ok(())
    }
    fn prefetch(&self, paths: &[PathBuf]) -> error::Result<()> {
        self.snapshot.prefetch(paths)
    }
    #[tracing::instrument(name = "output.input-read", skip_all, err, fields(action = "public", read_bytes = tracing::field::Empty, retained_bytes = tracing::field::Empty))]
    fn read_public(&self, path: &Path) -> error::Result<Vec<u8>> {
        let bytes = self.snapshot.read_public(path)?;
        tracing::Span::current().record("read_bytes", bytes.len() as u64);
        tracing::Span::current().record("retained_bytes", self.snapshot.retained_bytes() as u64);
        self.reads
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .entry(path.into())
            .or_insert_with(|| Observation::Value(digest(&bytes)));
        Ok(bytes)
    }
    fn open_stream(&self, path: &Path) -> error::Result<Box<dyn SourceStream>> {
        self.snapshot.open_stream(path)
    }
    fn digest_unretained(&self, path: &Path) -> error::Result<String> {
        let hash = self.snapshot.digest_unretained(path);
        self.reads
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .entry(path.into())
            .or_insert_with(|| Observation::from(&hash));
        hash
    }
    fn digest(&self, path: &Path) -> error::Result<String> {
        let hash = self.snapshot.digest(path);
        self.reads
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .entry(path.into())
            .or_insert_with(|| Observation::from(&hash));
        hash
    }

    fn link(&self, path: &Path) -> error::Result<Option<PathBuf>> {
        self.snapshot.link(path)
    }
    fn project(&self, path: &Path) -> error::Result<Option<Node>> {
        let result = self.snapshot.project(path);
        self.nodes
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .entry(path.into())
            .or_insert_with(|| Observation::from(&result));
        result
    }
    fn children(&self, path: &Path) -> error::Result<Vec<Child>> {
        self.snapshot.children(path)
    }
    fn non_native_paths(&self, path: &Path) -> error::Result<Vec<String>> {
        self.snapshot.non_native_paths(path)
    }
    fn read(&self, path: &Path) -> error::Result<Vec<u8>> {
        Ok(self.read_shared(path)?.to_vec())
    }
    #[tracing::instrument(name = "output.input-read", skip_all, err, fields(action = "private", read_bytes = tracing::field::Empty, retained_bytes = tracing::field::Empty))]
    fn read_shared(&self, path: &Path) -> error::Result<Arc<[u8]>> {
        let bytes = self.snapshot.read_shared(path)?;
        tracing::Span::current().record("read_bytes", bytes.len() as u64);
        tracing::Span::current().record("retained_bytes", self.snapshot.retained_bytes() as u64);
        self.reads
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .entry(path.into())
            .or_insert_with(|| Observation::Value(digest(&bytes)));
        Ok(bytes)
    }
}
