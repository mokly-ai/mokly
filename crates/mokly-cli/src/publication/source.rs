//! Read installed publication files against their finalized ownership entries.

use std::io::Read;
use std::path::Path;

use cap_std::fs::Dir;
use mokly_model::output::ownership::Entry;
use mokly_model::output::validation::{INDEX, digest};
use mokly_publish::error::{Error, Result};
use mokly_publish::snapshot::BlobSource;
use mokly_static::file_read::{open_confined, open_root};

/// The installed output directory of one publication build.
pub struct InstalledBlobs {
    directory: Dir,
}

impl InstalledBlobs {
    /// Bind reads to the directory that the static build installed.
    pub fn open(path: &Path) -> Result<Self> {
        let directory = match open_root(path) {
            Ok(directory) => directory,
            Err(source) => {
                return Err(Error::InvalidInstalledFile {
                    path: INDEX.into(),
                    source: Some(Box::new(source)),
                });
            }
        };
        Ok(Self { directory })
    }
}

impl BlobSource for InstalledBlobs {
    fn read(&self, entry: &Entry) -> Result<Vec<u8>> {
        let invalid = |source| Error::InvalidInstalledFile {
            path: entry.path.clone(),
            source,
        };
        let file = match open_confined(&self.directory, Path::new(&entry.path)) {
            Ok(file) => file,
            Err(source) => return Err(invalid(Some(Box::new(source)))),
        };
        let mut bytes = Vec::new();
        if let Err(source) = file
            .take(entry.size.saturating_add(1))
            .read_to_end(&mut bytes)
        {
            return Err(invalid(Some(Box::new(source))));
        }
        if bytes.len() as u64 != entry.size || digest(&bytes) != entry.sha256 {
            return Err(invalid(None));
        }
        Ok(bytes)
    }
}
