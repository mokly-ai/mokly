//! Stream exclusive output writes and retain their ownership entries.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_model::canonical::compare_utf16;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::ownership::{Entry, Ownership};
use mokly_model::output::paths::Paths;
use mokly_model::output::upload::UploadMetadata;
use mokly_model::output::validation::{MANIFEST, MARKER, digest};
use mokly_model::routes;
use mokly_model::versions::EXPORT_OWNERSHIP;
use mokly_platform::rename::Rename;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::stream::SourceStream;

use crate::admission::AdmissionResult;
use crate::comparison_deferred::DeferredDocuments;
use crate::error::{Error, InternalError, Result};
use crate::filesystem::Files;
use crate::fingerprint;
use crate::transaction::Cancellation;
use crate::{identity, location};

/// The writer of one private transaction stage.
pub struct StageWriter {
    directory: PathBuf,
    files: Arc<dyn Files>,
    rename: Arc<dyn Rename>,
    cancellation: Arc<dyn Cancellation>,
    complete: Arc<AtomicBool>,
    output: WrittenFiles,
    pending: bool,
    before_document_memory_limit: usize,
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
            output,
            pending: false,
            before_document_memory_limit,
        })
    }

    /// Admit, write, and record one ordinary file.
    pub fn write(&mut self, path: &str, bytes: &[u8]) -> Result<()> {
        self.output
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
        let size = stream.length();
        let destination = self
            .output
            .admit_file(path, size, self.cancellation.as_ref())?;
        let result = ensure_parent(self.files.as_ref(), &destination)
            .and_then(|()| self.files.create_file(&destination))
            .and_then(
                |mut output| match stream.copy_verified(input, expected, output.as_mut()) {
                    Err(SourceError::Changed { path }) => Err(Error::InputsChanged { path }),
                    result => fingerprint::source(result),
                },
            );
        self.output.failed |= result.is_err();
        result?;
        self.output.entries.push(Entry {
            path: path.to_owned(),
            size,
            sha256: expected.to_owned(),
        });
        Ok(())
    }

    /// Write the optional manifest, then the sorted ownership marker, and seal the stage.
    pub fn finish(mut self, metadata: Option<UploadMetadata>) -> Result<Artifact> {
        if self.pending {
            return Err(Error::Unexpected {
                path: self.output.root.join(pending_path()),
            });
        }
        self.output.check_writes()?;
        if let Some(metadata) = &metadata {
            let bytes = format_bytes(metadata.bytes())?;
            self.write(MANIFEST, &bytes)?;
        }
        let mut files = self.output.entries;
        files.sort_by(|a, b| compare_utf16(&a.path, &b.path));
        let ownership = Ownership {
            schema_version: EXPORT_OWNERSHIP,
            files,
        };
        let marker = format_bytes(ownership.bytes())?;
        checkpoint(self.cancellation.as_ref())?;
        self.files.write(&self.output.root.join(MARKER), &marker)?;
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

    pub(crate) fn entries(&self) -> &[Entry] {
        &self.output.entries
    }

    pub(crate) fn checkpoint(&self) -> Result<()> {
        checkpoint(self.cancellation.as_ref())
    }

    /// The command signal that this writer checks, for work that feeds it.
    pub(crate) fn cancellation(&self) -> Arc<dyn Cancellation> {
        Arc::clone(&self.cancellation)
    }

    pub(crate) fn comparison(&mut self) -> Result<PendingComparison<'_>> {
        let root = self.output.root.join(pending_path());
        if self.pending {
            return Err(Error::Unexpected { path: root });
        }
        self.pending = true;
        Ok(PendingComparison {
            stage: self,
            output: WrittenFiles::new(root),
        })
    }
}

/// Generation-relative writes whose paths become final when its digest is known.
pub(crate) struct PendingComparison<'a> {
    stage: &'a mut StageWriter,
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
            self.stage.output.root.join(".before-documents"),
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
        for entry in &mut self.output.entries {
            entry.path = format!("{prefix}{}", entry.path);
            self.stage.output.paths.insert(&entry.path).admit()?;
        }
        if !self.output.entries.is_empty() {
            let destination = self.stage.output.root.join(prefix.trim_end_matches('/'));
            if let Err(source) = self.stage.rename.exclusive(&self.output.root, &destination) {
                return Err(InternalError::Rename { source }.into());
            }
            self.stage.output.entries.extend(self.output.entries);
        }
        self.stage.pending = false;
        Ok(prefix)
    }
}

struct WrittenFiles {
    root: PathBuf,
    paths: Paths,
    entries: Vec<Entry>,
    failed: bool,
}

impl WrittenFiles {
    fn new(root: PathBuf) -> Self {
        Self {
            root,
            paths: Paths::default(),
            entries: Vec::new(),
            failed: false,
        }
    }

    fn admit_file(
        &mut self,
        path: &str,
        size: u64,
        cancellation: &dyn Cancellation,
    ) -> Result<PathBuf> {
        self.paths
            .insert_file(path, usize::try_from(size).unwrap_or(usize::MAX))
            .admit()?;
        checkpoint(cancellation)?;
        Ok(self.root.join(path))
    }

    fn write(
        &mut self,
        files: &dyn Files,
        cancellation: &dyn Cancellation,
        path: &str,
        bytes: &[u8],
    ) -> Result<()> {
        let size = bytes.len() as u64;
        let destination = self.admit_file(path, size, cancellation)?;
        let result =
            ensure_parent(files, &destination).and_then(|()| files.write(&destination, bytes));
        self.failed |= result.is_err();
        result?;
        self.entries.push(Entry {
            path: path.to_owned(),
            size,
            sha256: digest(bytes),
        });
        Ok(())
    }

    fn check_writes(&self) -> Result<()> {
        if self.failed {
            return Err(Error::Unexpected {
                path: self.root.clone(),
            });
        }
        Ok(())
    }
}

fn ensure_parent(files: &dyn Files, destination: &Path) -> Result<()> {
    if let Some(parent) = destination.parent() {
        location::directories(files, parent)?;
    }
    Ok(())
}

fn pending_path() -> String {
    routes::comparison_generation(".pending")
        .trim_end_matches('/')
        .to_owned()
}

fn checkpoint(cancellation: &dyn Cancellation) -> Result<()> {
    if cancellation.requested() {
        return Err(Error::Cancelled);
    }
    Ok(())
}

fn format_bytes(bytes: mokly_model::output::error::Result<Vec<u8>>) -> Result<Vec<u8>> {
    match bytes {
        Ok(bytes) => Ok(bytes),
        Err(source) => Err(InternalError::Format { source }.into()),
    }
}
