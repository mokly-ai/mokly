//! Read installed publication files against their finalized ownership entries.

use std::io::Read;
use std::path::PathBuf;

use mokly_model::output::ownership::Entry;
use mokly_model::output::validation::digest;
use mokly_publish::error::{Error, Result};
use mokly_publish::snapshot::BlobSource;
use mokly_static::file_read::open;

/// The installed output directory of one publication build.
pub struct InstalledBlobs {
    directory: PathBuf,
}

impl InstalledBlobs {
    /// Bind reads to the directory that the static build installed.
    pub fn new(directory: PathBuf) -> Self {
        Self { directory }
    }
}

impl BlobSource for InstalledBlobs {
    fn read(&self, entry: &Entry) -> Result<Vec<u8>> {
        let invalid = || Error::InvalidInstalledFile {
            path: entry.path.clone(),
        };
        let path = self.directory.join(&entry.path);
        let Ok(file) = open(&path) else {
            return Err(invalid());
        };
        let mut bytes = Vec::new();
        if file
            .take(entry.size.saturating_add(1))
            .read_to_end(&mut bytes)
            .is_err()
            || bytes.len() as u64 != entry.size
            || digest(&bytes) != entry.sha256
        {
            return Err(invalid());
        }
        Ok(bytes)
    }
}
