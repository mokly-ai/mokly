//! Admit file writes and keep their records for the stage or comparison generation.

use std::path::{Path, PathBuf};

use mokly_model::output::ownership::Entry;
use mokly_model::output::paths::Paths;
use mokly_model::output::validation::digest;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::stream::SourceStream;

use crate::admission::AdmissionResult;
use crate::error::{Error, Result};
use crate::filesystem::Files;
use crate::transaction::Cancellation;
use crate::{fingerprint, location};

pub(crate) struct WrittenFiles {
    existing: PathBuf,
    pub(crate) root: PathBuf,
    pub(crate) paths: Paths,
    pub(crate) entries: Vec<Entry>,
    failed: bool,
}

impl WrittenFiles {
    /// Files below `root`. Their directories are made below `existing`, `root` or a
    /// directory above it, which is never made again after it goes away.
    pub(crate) fn new(existing: PathBuf, root: PathBuf) -> Self {
        Self {
            existing,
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

    pub(crate) fn write(
        &mut self,
        files: &dyn Files,
        cancellation: &dyn Cancellation,
        path: &str,
        bytes: &[u8],
    ) -> Result<()> {
        let size = bytes.len() as u64;
        let destination = self.admit_file(path, size, cancellation)?;
        let result = ensure_parent(files, &self.existing, &destination)
            .and_then(|()| files.write(&destination, bytes));
        self.failed |= result.is_err();
        result?;
        self.entries.push(Entry {
            path: path.to_owned(),
            size,
            sha256: digest(bytes),
        });
        Ok(())
    }

    pub(crate) fn write_stream(
        &mut self,
        files: &dyn Files,
        cancellation: &dyn Cancellation,
        path: &str,
        input: &Path,
        expected: &str,
        stream: &mut dyn SourceStream,
    ) -> Result<()> {
        let size = stream.length();
        let destination = self.admit_file(path, size, cancellation)?;
        let result = ensure_parent(files, &self.existing, &destination)
            .and_then(|()| files.create_file(&destination))
            .and_then(
                |mut output| match stream.copy_verified(input, expected, output.as_mut()) {
                    Err(SourceError::Changed { path }) => Err(Error::InputsChanged { path }),
                    result => fingerprint::source(result),
                },
            );
        self.failed |= result.is_err();
        result?;
        self.entries.push(Entry {
            path: path.to_owned(),
            size,
            sha256: expected.to_owned(),
        });
        Ok(())
    }

    pub(crate) fn check_writes(&self) -> Result<()> {
        if self.failed {
            return Err(Error::Unexpected {
                path: self.root.clone(),
            });
        }
        Ok(())
    }
}

fn ensure_parent(files: &dyn Files, root: &Path, destination: &Path) -> Result<()> {
    if let Some(parent) = destination.parent() {
        location::directories(files, root, parent)?;
    }
    Ok(())
}

pub(crate) fn checkpoint(cancellation: &dyn Cancellation) -> Result<()> {
    if cancellation.requested() {
        return Err(Error::Cancelled);
    }
    Ok(())
}
