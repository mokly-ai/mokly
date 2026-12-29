//! Bound comparison payloads in memory and spill privately without owning output files.

use std::borrow::Cow;
use std::path::PathBuf;
use std::sync::Arc;

use crate::error::Result;
use crate::filesystem::{Files, SpillFile};

/// The bytes of one record, which any thread can read back in any order.
pub(crate) enum StoredBytes {
    Buffered(Box<[u8]>),
    Spilled {
        file: Arc<dyn SpillFile>,
        offset: u64,
        size: usize,
    },
}

impl StoredBytes {
    pub(crate) fn read(&self) -> Result<Cow<'_, [u8]>> {
        match self {
            Self::Buffered(bytes) => Ok(Cow::Borrowed(bytes)),
            Self::Spilled { file, offset, size } => Ok(Cow::Owned(file.read(*offset, *size)?)),
        }
    }
}

/// One store's memory budget, and the one unnamed file that takes the rest. The file ends
/// with the store and its records, so an installed stage cannot hold it.
pub(crate) struct Scratch {
    files: Arc<dyn Files>,
    stage: PathBuf,
    limit: usize,
    buffered: usize,
    file: Option<Arc<dyn SpillFile>>,
    written: u64,
}

impl Scratch {
    /// Keep up to `limit` bytes in memory and the rest on the file system of `stage`.
    pub(crate) fn new(files: Arc<dyn Files>, stage: PathBuf, limit: usize) -> Self {
        Self {
            files,
            stage,
            limit,
            buffered: 0,
            file: None,
            written: 0,
        }
    }

    pub(crate) fn save(&mut self, bytes: Cow<'_, [u8]>) -> Result<StoredBytes> {
        let size = bytes.len();
        if size <= self.limit - self.buffered {
            self.buffered += size;
            return Ok(StoredBytes::Buffered(bytes.into_owned().into_boxed_slice()));
        }
        let file = match &self.file {
            Some(file) => file,
            None => self.file.insert(self.files.spill_file(&self.stage)?),
        };
        let offset = self.written;
        file.write(offset, &bytes)?;
        self.written += size as u64;
        Ok(StoredBytes::Spilled {
            file: file.clone(),
            offset,
            size,
        })
    }
}
