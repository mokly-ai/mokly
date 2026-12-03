//! Stream exclusive output writes and retain their ownership entries.

use std::mem;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_model::canonical::compare_utf16;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::ownership::{Entry, Ownership};
use mokly_model::output::upload::UploadMetadata;
use mokly_model::output::validation::{MANIFEST, MARKER};
use mokly_model::routes;
use mokly_model::versions::EXPORT_OWNERSHIP;
use mokly_platform::rename::Rename;
use mokly_source_interface::stream::SourceStream;

use crate::admission::AdmissionResult;
use crate::comparison_deferred::DeferredDocuments;
use crate::error::{Error, InternalError, Result};
use crate::filesystem::Files;
use crate::identity;
use crate::stage_files::{WrittenFiles, checkpoint};
use crate::transaction::Cancellation;

/// The writer of one private transaction stage.
pub struct StageWriter {
    directory: PathBuf,
    files: Arc<dyn Files>,
    rename: Arc<dyn Rename>,
    cancellation: Arc<dyn Cancellation>,
    complete: Arc<AtomicBool>,
    output: Mutex<StageOutput>,
    before_document_memory_limit: usize,
}

struct StageOutput {
    files: WrittenFiles,
    pending: bool,
}

impl StageWriter {
    pub(crate) fn open(
        directory: PathBuf,
        root: PathBuf,
        files: Arc<dyn Files>,
        rename: Arc<dyn Rename>,
        cancellation: Arc<dyn Cancellation>,
        complete: Arc<AtomicBool>,
        before_document_memory_limit: usize,
    ) -> Result<Self> {
        let mut output = WrittenFiles::new(root);
        output.paths.insert(&pending_path()).admit()?;
        files.mkdir(&output.root)?;
        Ok(Self {
            directory,
            files,
            rename,
            cancellation,
            complete,
            output: Mutex::new(StageOutput {
                files: output,
                pending: false,
            }),
            before_document_memory_limit,
        })
    }

    /// Admit, write, and record one ordinary file.
    pub fn write(&mut self, path: &str, bytes: &[u8]) -> Result<()> {
        self.write_file(path, bytes)
    }

    /// Write an ordinary file while a comparison generation is pending.
    pub(crate) fn write_file(&self, path: &str, bytes: &[u8]) -> Result<()> {
        self.output()
            .files
            .write(self.files.as_ref(), self.cancellation.as_ref(), path, bytes)
    }

    /// Create and write one ordinary file while verifying the captured input digest.
    pub fn write_stream(
        &mut self,
        path: &str,
        input: &Path,
        expected: &str,
        stream: &mut dyn SourceStream,
    ) -> Result<()> {
        self.output().files.write_stream(
            self.files.as_ref(),
            self.cancellation.as_ref(),
            path,
            input,
            expected,
            stream,
        )
    }

    /// Write the optional manifest, then the sorted ownership marker, and seal the stage.
    pub fn finish(mut self, metadata: Option<UploadMetadata>) -> Result<Artifact> {
        let output = self
            .output
            .get_mut()
            .unwrap_or_else(|error| error.into_inner());
        if output.pending {
            return Err(Error::Unexpected {
                path: output.files.root.join(pending_path()),
            });
        }
        output.files.check_writes()?;
        if let Some(metadata) = &metadata {
            let bytes = format_bytes(metadata.bytes())?;
            output.files.write(
                self.files.as_ref(),
                self.cancellation.as_ref(),
                MANIFEST,
                &bytes,
            )?;
        }
        let mut files = mem::take(&mut output.files.entries);
        files.sort_by(|a, b| compare_utf16(&a.path, &b.path));
        let ownership = Ownership {
            schema_version: EXPORT_OWNERSHIP,
            files,
        };
        let marker = format_bytes(ownership.bytes())?;
        checkpoint(self.cancellation.as_ref())?;
        self.files.write(&output.files.root.join(MARKER), &marker)?;
        self.complete.store(true, Ordering::Release);
        Ok(Artifact {
            directory: self.directory,
            ownership,
            metadata,
        })
    }

    pub(crate) fn directory(&self) -> &Path {
        &self.directory
    }

    pub(crate) fn entries(&mut self) -> &[Entry] {
        &self
            .output
            .get_mut()
            .unwrap_or_else(|error| error.into_inner())
            .files
            .entries
    }

    pub(crate) fn checkpoint(&self) -> Result<()> {
        checkpoint(self.cancellation.as_ref())
    }

    /// The command signal that this writer checks, for work that feeds it.
    pub(crate) fn cancellation(&self) -> Arc<dyn Cancellation> {
        Arc::clone(&self.cancellation)
    }

    pub(crate) fn comparison(&self) -> Result<PendingComparison<'_>> {
        let mut output = self.output();
        let root = output.files.root.join(pending_path());
        if output.pending {
            return Err(Error::Unexpected { path: root });
        }
        output.pending = true;
        Ok(PendingComparison {
            stage: self,
            output: WrittenFiles::new(root),
        })
    }

    fn output(&self) -> MutexGuard<'_, StageOutput> {
        self.output
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }
}

/// Generation-relative writes whose paths become final when its digest is known.
pub(crate) struct PendingComparison<'a> {
    stage: &'a StageWriter,
    output: WrittenFiles,
}

impl PendingComparison<'_> {
    pub(crate) fn write(&mut self, path: &str, bytes: &[u8]) -> Result<()> {
        self.output.write(
            self.stage.files.as_ref(),
            self.stage.cancellation.as_ref(),
            path,
            bytes,
        )
    }

    pub(crate) fn checkpoint(&self) -> Result<()> {
        self.stage.checkpoint()
    }

    pub(crate) fn deferred_documents<'a>(&self) -> DeferredDocuments<'a> {
        DeferredDocuments::new(
            Arc::clone(&self.stage.files),
            self.stage.output().files.root.join(".before-documents"),
            self.stage.before_document_memory_limit,
        )
    }

    pub(crate) fn finish(mut self) -> Result<String> {
        self.output.check_writes()?;
        let generation = identity::digest_paths(
            self.output
                .entries
                .iter()
                .map(|entry| (entry.path.as_str(), entry.sha256.as_str())),
        );
        let prefix = routes::comparison_generation(&generation);
        let mut stage = self.stage.output();
        for entry in &mut self.output.entries {
            entry.path = format!("{prefix}{}", entry.path);
            stage.files.paths.insert(&entry.path).admit()?;
        }
        if !self.output.entries.is_empty() {
            let destination = stage.files.root.join(prefix.trim_end_matches('/'));
            if let Err(source) = self.stage.rename.exclusive(&self.output.root, &destination) {
                return Err(InternalError::Rename { source }.into());
            }
            stage.files.entries.extend(self.output.entries);
        }
        stage.pending = false;
        Ok(prefix)
    }
}

fn pending_path() -> String {
    routes::comparison_generation(".pending")
        .trim_end_matches('/')
        .to_owned()
}

fn format_bytes(bytes: mokly_model::output::error::Result<Vec<u8>>) -> Result<Vec<u8>> {
    match bytes {
        Ok(bytes) => Ok(bytes),
        Err(source) => Err(InternalError::Format { source }.into()),
    }
}
