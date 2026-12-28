//! Destinations of converted files: memory for reads, a private directory for extraction.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use crate::error::{Error, IoResult, Result};

/// The converted files of one conversion call, addressed by entry index.
pub(crate) trait BatchFiles: Send {
    /// Start the file of the entry at `index`, replacing earlier bytes.
    fn open(&mut self, index: usize) -> Result<()>;
    /// Append converted bytes to the file of the entry at `index`.
    fn write(&mut self, index: usize, bytes: &[u8]) -> Result<()>;
    /// Discard the files of a failed attempt before the next attempt starts.
    fn clear(&mut self) -> Result<()>;
}

/// Converted bytes kept in memory; reads return them without a disk copy.
pub(crate) struct MemoryFiles {
    files: Vec<Vec<u8>>,
}

impl MemoryFiles {
    pub(crate) fn new(count: usize) -> Self {
        Self {
            files: vec![Vec::new(); count],
        }
    }

    pub(crate) fn into_files(self) -> Vec<Vec<u8>> {
        self.files
    }
}

impl BatchFiles for MemoryFiles {
    fn open(&mut self, index: usize) -> Result<()> {
        let Some(file) = self.files.get_mut(index) else {
            return Err(Error::MalformedOutput);
        };
        file.clear();
        Ok(())
    }

    fn write(&mut self, index: usize, bytes: &[u8]) -> Result<()> {
        let Some(file) = self.files.get_mut(index) else {
            return Err(Error::MalformedOutput);
        };
        file.extend_from_slice(bytes);
        Ok(())
    }

    fn clear(&mut self) -> Result<()> {
        self.files.iter_mut().for_each(Vec::clear);
        Ok(())
    }
}

/// Where the converted files of one batch go, and the bytes that they may take there.
#[derive(Clone, Copy)]
pub(crate) struct Scratch<'a> {
    pub(crate) directory: &'a Path,
    pub(crate) space: usize,
}

/// Converted files in a private directory, so a large file never has to fit in memory.
/// Bytes past the space are not stored, and `complete` is then false.
pub(crate) struct DirectoryFiles<'a> {
    scratch: Scratch<'a>,
    stored: usize,
    complete: bool,
    paths: Vec<Option<PathBuf>>,
    current: Option<(usize, fs::File)>,
}

impl<'a> DirectoryFiles<'a> {
    pub(crate) fn new(scratch: Scratch<'a>, count: usize) -> Self {
        Self {
            scratch,
            stored: 0,
            complete: true,
            paths: vec![None; count],
            current: None,
        }
    }

    /// Whether the directory holds every converted byte.
    pub(crate) fn complete(&self) -> bool {
        self.complete
    }

    /// The file of each entry, in entry order; an entry that was never opened has none.
    pub(crate) fn into_paths(self) -> Vec<Option<PathBuf>> {
        self.paths
    }
}

impl BatchFiles for DirectoryFiles<'_> {
    fn open(&mut self, index: usize) -> Result<()> {
        let Some(slot) = self.paths.get_mut(index) else {
            return Err(Error::MalformedOutput);
        };
        let path = self.scratch.directory.join(format!("converted-{index}"));
        self.current = Some((index, fs::File::create(&path).git()?));
        *slot = Some(path);
        Ok(())
    }

    fn write(&mut self, index: usize, bytes: &[u8]) -> Result<()> {
        match &mut self.current {
            Some((current, file)) if *current == index => {
                let count = bytes.len().min(self.scratch.space - self.stored);
                self.stored += count;
                self.complete &= count == bytes.len();
                file.write_all(&bytes[..count]).git()
            }
            _ => Err(Error::MalformedOutput),
        }
    }

    fn clear(&mut self) -> Result<()> {
        self.current = None;
        for path in self.paths.iter_mut().filter_map(Option::take) {
            fs::remove_file(path).git()?;
        }
        self.stored = 0;
        self.complete = true;
        Ok(())
    }
}

/// Maps the positions of a batch subset to the entry indices of the whole call.
pub(crate) struct Indexed<'a> {
    pub(crate) files: &'a mut dyn BatchFiles,
    pub(crate) indices: &'a [usize],
}

impl Indexed<'_> {
    fn index(&self, position: usize) -> Result<usize> {
        self.indices
            .get(position)
            .copied()
            .ok_or(Error::MalformedOutput)
    }
}

impl BatchFiles for Indexed<'_> {
    fn open(&mut self, position: usize) -> Result<()> {
        let index = self.index(position)?;
        self.files.open(index)
    }

    fn write(&mut self, position: usize, bytes: &[u8]) -> Result<()> {
        let index = self.index(position)?;
        self.files.write(index, bytes)
    }

    fn clear(&mut self) -> Result<()> {
        self.files.clear()
    }
}

/// A `Write` view of one entry's file for a single-file stream; counts its bytes.
pub(crate) struct EntryWriter<'a> {
    files: &'a mut dyn BatchFiles,
    index: usize,
    written: usize,
    failure: Option<Error>,
}

impl<'a> EntryWriter<'a> {
    pub(crate) fn new(files: &'a mut dyn BatchFiles, index: usize) -> Self {
        Self {
            files,
            index,
            written: 0,
            failure: None,
        }
    }

    pub(crate) fn written(&self) -> usize {
        self.written
    }

    /// The typed store failure that stopped the stream, with the real OS
    /// error as its source; it wins over the copy error.
    pub(crate) fn failure(&mut self) -> Option<Error> {
        self.failure.take()
    }
}

impl Write for EntryWriter<'_> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        if self.failure.is_none()
            && let Err(error) = self.files.write(self.index, bytes)
        {
            self.failure = Some(error);
        }
        if self.failure.is_some() {
            return Err(io::Error::other("the converted file stopped"));
        }
        self.written = self.written.saturating_add(bytes.len());
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

#[cfg(test)]
#[path = "_tests_/checkout_files_tests.rs"]
mod checkout_files_tests;
