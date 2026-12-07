//! Bound comparison payloads in memory and spill privately without owning output files.

use std::borrow::Cow;
use std::path::PathBuf;
use std::sync::Arc;

use crate::error::Result;
use crate::filesystem::Files;

pub(crate) enum StoredBytes {
    Buffered(Box<[u8]>),
    Spilled { index: usize, size: usize },
}

pub(crate) struct Scratch {
    files: Arc<dyn Files>,
    path: PathBuf,
    limit: usize,
    buffered: usize,
    spilled: Option<usize>,
}

impl Scratch {
    pub(crate) fn new(files: Arc<dyn Files>, path: PathBuf, limit: usize) -> Self {
        Self {
            files,
            path,
            limit,
            buffered: 0,
            spilled: None,
        }
    }

    pub(crate) fn save(&mut self, bytes: Cow<'_, [u8]>) -> Result<StoredBytes> {
        let size = bytes.len();
        if size <= self.limit - self.buffered {
            self.buffered += size;
            return Ok(StoredBytes::Buffered(bytes.into_owned().into_boxed_slice()));
        }
        let index = match self.spilled {
            Some(count) => count,
            None => {
                self.files.mkdir(&self.path)?;
                self.spilled = Some(0);
                0
            }
        };
        self.files
            .write(&self.path.join(index.to_string()), &bytes)?;
        self.spilled = Some(index + 1);
        Ok(StoredBytes::Spilled { index, size })
    }

    pub(crate) fn read<'a>(&self, bytes: &'a StoredBytes) -> Result<Cow<'a, [u8]>> {
        match bytes {
            StoredBytes::Buffered(bytes) => Ok(Cow::Borrowed(bytes)),
            StoredBytes::Spilled { index, size } => Ok(Cow::Owned(
                self.files.read(&self.path.join(index.to_string()), *size)?,
            )),
        }
    }

    pub(crate) fn discard(self) -> Result<()> {
        if self.spilled.is_some() {
            self.files.remove_stage(&self.path)?;
        }
        Ok(())
    }
}
