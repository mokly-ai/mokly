//! Read installed publication files against their finalized ownership entries.

use std::io::Read;
use std::path::Path;

use cap_std::fs::Dir;
use mokly_model::output::ownership::Entry;
use mokly_model::output::validation::{INDEX, digest};
use mokly_publish::error::{Error, Result};
use mokly_publish::snapshot::BlobSource;
use mokly_static::file_read::{open_confined, open_root};
use tokio::sync::oneshot;

/// The installed output directory of one publication build. An upload round can end
/// while one of its reads still runs, and that read keeps this value.
///
/// Fields drop in order, so the directory closes before its release shows.
pub struct InstalledBlobs {
    directory: Dir,
    _open: oneshot::Sender<()>,
}

impl InstalledBlobs {
    /// Bind reads to the directory that the static build installed. The receiver ends
    /// when the last owner drops this value.
    pub fn open(path: &Path) -> Result<(Self, oneshot::Receiver<()>)> {
        let directory = match open_root(path) {
            Ok(directory) => directory,
            Err(source) => {
                return Err(Error::InvalidInstalledFile {
                    path: INDEX.into(),
                    source: Some(Box::new(source)),
                });
            }
        };
        let (open, released) = oneshot::channel();
        Ok((
            Self {
                directory,
                _open: open,
            },
            released,
        ))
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
