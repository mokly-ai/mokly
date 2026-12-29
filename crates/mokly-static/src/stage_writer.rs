//! Stream exclusive output writes and retain their ownership entries.

use std::mem;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_model::canonical::compare_utf16;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::ownership::Ownership;
use mokly_model::output::upload::UploadMetadata;
use mokly_model::output::validation::{INDEX, MANIFEST, MARKER};
use mokly_model::routes;
use mokly_model::versions::EXPORT_OWNERSHIP;
use mokly_platform::rename::Rename;
use mokly_source_interface::stream::SourceStream;

use crate::admission::AdmissionResult;
use crate::comparison_deferred::DeferredDocuments;
use crate::comparison_scratch::Scratch;
use crate::error::{Error, InternalError, Result};
use crate::filesystem::Files;
use crate::identity;
use crate::stage_files::{WrittenFiles, checkpoint};
use crate::transaction::Cancellation;

/// The writer of one private transaction stage.
pub struct StageWriter {
    directory: PathBuf,
    complete: Arc<AtomicBool>,
    stage: Arc<Stage>,
}

struct Stage {
    files: Arc<dyn Files>,
    rename: Arc<dyn Rename>,
    cancellation: Arc<dyn Cancellation>,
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
        let mut output = WrittenFiles::new(root.clone(), root);
        output.paths.insert(&pending_path()).admit()?;
        files.mkdir(&output.root)?;
        Ok(Self {
            directory,
            complete,
            stage: Arc::new(Stage {
                files,
                rename,
                cancellation,
                output: Mutex::new(StageOutput {
                    files: output,
                    pending: false,
                }),
                before_document_memory_limit,
            }),
        })
    }

    /// Admit, write, and record one ordinary file.
    pub fn write(&mut self, path: &str, bytes: &[u8]) -> Result<()> {
        self.write_file(path, bytes)
    }

    /// Write an ordinary file while a comparison generation is pending.
    pub(crate) fn write_file(&self, path: &str, bytes: &[u8]) -> Result<()> {
        self.stage.output().files.write(
            self.stage.files.as_ref(),
            self.stage.cancellation.as_ref(),
            path,
            bytes,
        )
    }

    /// Create and write one ordinary file while verifying the captured input digest.
    pub fn write_stream(
        &mut self,
        path: &str,
        input: &Path,
        expected: &str,
        stream: &mut dyn SourceStream,
    ) -> Result<()> {
        self.stage.output().files.write_stream(
            self.stage.files.as_ref(),
            self.stage.cancellation.as_ref(),
            path,
            input,
            expected,
            stream,
        )
    }

    /// Write the optional manifest, then the sorted ownership marker, and seal the stage.
    pub fn finish(self, metadata: Option<UploadMetadata>) -> Result<Artifact> {
        let mut output = self.stage.output();
        if output.pending {
            return Err(Error::Unexpected {
                path: output.files.root.join(pending_path()),
            });
        }
        output.files.check_writes()?;
        if let Some(metadata) = &metadata {
            let bytes = format_bytes(metadata.bytes())?;
            output.files.write(
                self.stage.files.as_ref(),
                self.stage.cancellation.as_ref(),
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
        checkpoint(self.stage.cancellation.as_ref())?;
        self.stage
            .files
            .write(&output.files.root.join(MARKER), &marker)?;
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

    #[cfg(test)]
    pub(crate) fn entries(&self) -> Vec<mokly_model::output::ownership::Entry> {
        self.stage.output().files.entries.clone()
    }

    pub(crate) fn deployment_id(&self, index_digest: &str) -> String {
        identity::digest_paths(
            self.stage
                .output()
                .files
                .entries
                .iter()
                .map(|entry| (entry.path.as_str(), entry.sha256.as_str()))
                .chain([(INDEX, index_digest)]),
        )
    }

    pub(crate) fn checkpoint(&self) -> Result<()> {
        checkpoint(self.stage.cancellation.as_ref())
    }

    /// The command signal that this writer checks, for work that feeds it.
    pub(crate) fn cancellation(&self) -> Arc<dyn Cancellation> {
        Arc::clone(&self.stage.cancellation)
    }

    pub(crate) fn comparison(&self) -> Result<PendingComparison> {
        let mut output = self.stage.output();
        let root = output.files.root.join(pending_path());
        if output.pending {
            return Err(Error::Unexpected { path: root });
        }
        output.pending = true;
        Ok(PendingComparison {
            stage: Arc::clone(&self.stage),
            output: WrittenFiles::new(output.files.root.clone(), root),
        })
    }
}

impl Stage {
    fn output(&self) -> MutexGuard<'_, StageOutput> {
        self.output
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }
}

/// Generation-relative writes whose paths become final when its digest is known.
pub(crate) struct PendingComparison {
    stage: Arc<Stage>,
    output: WrittenFiles,
}

impl PendingComparison {
    pub(crate) fn write(&mut self, path: &str, bytes: &[u8]) -> Result<()> {
        self.output.write(
            self.stage.files.as_ref(),
            self.stage.cancellation.as_ref(),
            path,
            bytes,
        )
    }

    pub(crate) fn checkpoint(&self) -> Result<()> {
        checkpoint(self.stage.cancellation.as_ref())
    }

    pub(crate) fn deferred_documents(&self) -> DeferredDocuments {
        DeferredDocuments::new(self.scratch(self.stage.before_document_memory_limit))
    }

    /// The storage of one store. What passes `memory_limit` goes into one unnamed file on
    /// the file system of the stage.
    pub(crate) fn scratch(&self, memory_limit: usize) -> Scratch {
        Scratch::new(
            Arc::clone(&self.stage.files),
            self.stage.output().files.root.clone(),
            memory_limit,
        )
    }

    pub(crate) fn discard(self) -> Result<()> {
        let mut stage = self.stage.output();
        let files = self.stage.files.as_ref();
        if files.entry(&self.output.root)?.is_some() {
            files.remove_stage(&self.output.root)?;
            let mut parent = self.output.root.parent();
            while let Some(path) = parent.filter(|path| *path != stage.files.root) {
                if !files.children(path)?.is_empty() {
                    break;
                }
                files.rmdir(path)?;
                parent = path.parent();
            }
        }
        stage.pending = false;
        Ok(())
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
