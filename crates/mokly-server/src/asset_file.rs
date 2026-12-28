//! Request-owned temporary files and hashing as bytes are written.

use std::fs::File;
use std::io::{self, Read, Write};
#[cfg(unix)]
use std::os::unix::fs::FileExt;
#[cfg(windows)]
use std::os::windows::fs::FileExt;

use axum::http::HeaderValue;
use flate2::Compression;
use flate2::write::GzEncoder;
use sha2::{Digest, Sha256};

use crate::error::{InternalError, Result, ServerError};
use crate::file_pass::FilePass;
use crate::public_read::OpenedFile;
use crate::validator::{self, Fingerprint};

/// Count the bytes of one representation, and hash them when asked. It keeps no byte.
pub(crate) struct TagWriter {
    length: u64,
    sha: Option<Sha256>,
}

impl TagWriter {
    /// Start with an optional strong digest accumulator.
    pub(crate) fn new(hash: bool) -> Self {
        Self {
            length: 0,
            sha: hash.then(Sha256::new),
        }
    }

    /// Format the tag of the written bytes, when the writer calculated one.
    pub(crate) fn finish(self) -> Result<Option<HeaderValue>> {
        self.sha
            .map(|sha| validator::hash(&sha.finalize()))
            .transpose()
    }
}

impl Write for TagWriter {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.length += bytes.len() as u64;
        if let Some(sha) = &mut self.sha {
            sha.update(bytes);
        }
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// An unnamed copy that can calculate its SHA-256 during the write.
pub(crate) struct CaptureWriter {
    file: File,
    tag: TagWriter,
}

impl CaptureWriter {
    /// Open temporary storage with an optional strong digest accumulator.
    pub(crate) fn new(hash: bool) -> Result<Self> {
        match tempfile::tempfile() {
            Ok(file) => Ok(Self {
                file,
                tag: TagWriter::new(hash),
            }),
            Err(source) => Err(InternalError::Io { source }.into()),
        }
    }

    /// Transfer the completed file and the tag, when the writer calculated one.
    pub(crate) fn finish(self, content_type: String) -> Result<(OpenedFile, Option<HeaderValue>)> {
        let length = self.tag.length;
        let tag = self.tag.finish()?;
        Ok((
            OpenedFile {
                file: self.file,
                length,
                content_type,
            },
            tag,
        ))
    }
}

impl Write for CaptureWriter {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let count = self.file.write(bytes)?;
        self.tag.write(&bytes[..count])
    }

    fn flush(&mut self) -> io::Result<()> {
        self.file.flush()
    }
}

/// Fixed-size metadata for deterministic gzip output of one identity version.
#[derive(Clone)]
pub(crate) struct GzipMetadata {
    pub(crate) length: u64,
    pub(crate) etag: HeaderValue,
}

/// Create a gzip copy and reuse a known tag or hash the encoded bytes as they are written.
pub(crate) fn gzip_copy(
    source: &OpenedFile,
    known: Option<GzipMetadata>,
    pass: &FilePass,
) -> Result<Option<(OpenedFile, GzipMetadata)>> {
    let writer = CaptureWriter::new(known.is_none())?;
    let Some((_, writer)) = encode(&mut AtOffset::new(source, 0), writer, pass)? else {
        return Ok(None);
    };
    let (opened, tag) = writer.finish(source.content_type.clone())?;
    let metadata = match known {
        Some(known) if known.length == opened.length => known,
        Some(_) => return Err(ServerError::InvalidAssets),
        None => GzipMetadata {
            length: opened.length,
            etag: tag.ok_or(ServerError::InvalidAssets)?,
        },
    };
    Ok(Some((opened, metadata)))
}

/// Describe the gzip form of a live source and the version that it encodes, without a file.
pub(crate) fn gzip_metadata(
    source: OpenedFile,
    pass: &FilePass,
) -> Result<Option<(Fingerprint, GzipMetadata)>> {
    let mut input = source.file.take(source.length);
    let Some((version, writer)) = encode(&mut input, TagWriter::new(true), pass)? else {
        return Ok(None);
    };
    let length = writer.length;
    let etag = writer.finish()?.ok_or(ServerError::InvalidAssets)?;
    Ok(Some((version, GzipMetadata { length, etag })))
}

fn encode<Output: Write>(
    input: &mut dyn Read,
    output: Output,
    pass: &FilePass,
) -> Result<Option<(Fingerprint, Output)>> {
    let mut encoder = GzEncoder::new(output, Compression::fast());
    let Some(version) = pass.run(input, &mut encoder)? else {
        return Ok(None);
    };
    match encoder.finish() {
        Ok(output) => Ok(Some((version, output))),
        Err(source) => Err(InternalError::Io { source }.into()),
    }
}

/// A reader limited to a capture's length, with its own byte offset.
pub(crate) struct AtOffset<'a> {
    opened: &'a OpenedFile,
    offset: u64,
}

impl<'a> AtOffset<'a> {
    /// Start at the caller's offset without changing another reader's position.
    pub(crate) fn new(opened: &'a OpenedFile, offset: u64) -> Self {
        Self { opened, offset }
    }
}

impl Read for AtOffset<'_> {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let count = (self.opened.length - self.offset).min(buffer.len() as u64) as usize;
        let buffer = &mut buffer[..count];
        #[cfg(unix)]
        let length = self.opened.file.read_at(buffer, self.offset)?;
        #[cfg(windows)]
        let length = self.opened.file.seek_read(buffer, self.offset)?;
        self.offset += length as u64;
        Ok(length)
    }
}
