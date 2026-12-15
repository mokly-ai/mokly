//! Bounded storage for the generated stylesheets of one render generation.

use std::collections::{BTreeMap, btree_map::Entry};
use std::fmt;
use std::io::{self, Read, Write};
use std::mem;
use std::sync::Arc;

use flate2::Compression;
use flate2::read::ZlibDecoder;
use flate2::write::ZlibEncoder;
use mokly_model::material;

const DEFAULT_LIMIT: usize = 64 * 1024 * 1024;
const DIGEST_LENGTH: usize = 64;

/// Compressed stylesheet bytes and the digest of the original CSS.
#[derive(Clone)]
pub struct KeptStylesheet {
    /// SHA-256 digest of the uncompressed bytes.
    pub digest: String,
    /// Zlib-compressed CSS shared with the comparison capture.
    pub encoded: Arc<[u8]>,
}

impl fmt::Debug for KeptStylesheet {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("KeptStylesheet")
            .field("digest_len", &self.digest.len())
            .field("encoded_len", &self.encoded.len())
            .finish()
    }
}

/// Bounded collection of compressed stylesheets keyed by generated route.
pub(crate) struct StylesheetTexts {
    texts: BTreeMap<String, KeptStylesheet>,
    bytes: usize,
    limit: usize,
}

impl Default for StylesheetTexts {
    fn default() -> Self {
        Self::new(DEFAULT_LIMIT)
    }
}

impl StylesheetTexts {
    /// Create an empty collection with the given byte limit.
    pub(crate) fn new(limit: usize) -> Self {
        Self {
            texts: BTreeMap::new(),
            bytes: 0,
            limit,
        }
    }

    /// Keep the first text for a route if it fits the remaining budget.
    pub(crate) fn keep(&mut self, route: &str, css: &str) {
        let fixed = mem::size_of::<(String, KeptStylesheet)>() + route.len() + DIGEST_LENGTH;
        let Some(limit) = (self.limit - self.bytes).checked_sub(fixed) else {
            return;
        };
        let Entry::Vacant(entry) = self.texts.entry(route.to_owned()) else {
            return;
        };
        let Some(encoded) = compress_within(css.as_bytes(), limit) else {
            return;
        };
        let charge = fixed + encoded.len();
        entry.insert(KeptStylesheet {
            digest: material::digest(css.as_bytes()),
            // This copies into an exact-size buffer and frees the encoder's spare
            // capacity so the kept memory matches the charge.
            encoded: encoded.into(),
        });
        self.bytes += charge;
    }

    /// Share the compressed bytes and copy their digest.
    pub(crate) fn get(&self, route: &str) -> Option<KeptStylesheet> {
        self.texts.get(route).cloned()
    }

    /// Restore the original CSS bytes if the route is kept and can be decoded.
    pub(crate) fn text(&self, route: &str) -> Option<Vec<u8>> {
        let kept = self.texts.get(route)?;
        let mut bytes = Vec::new();
        ZlibDecoder::new(kept.encoded.as_ref())
            .read_to_end(&mut bytes)
            .ok()?;
        Some(bytes)
    }
}

/// Compress the input with zlib into at most `limit` bytes. Stop reading and
/// return `None` once the compressed text passes the limit.
fn compress_within(mut input: impl Read, limit: usize) -> Option<Vec<u8>> {
    let writer = CappedWriter {
        bytes: Vec::new(),
        limit,
    };
    let mut encoder = ZlibEncoder::new(writer, Compression::fast());
    io::copy(&mut input, &mut encoder).ok()?;
    encoder.finish().ok().map(|writer| writer.bytes)
}

struct CappedWriter {
    bytes: Vec<u8>,
    limit: usize,
}

impl Write for CappedWriter {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        if bytes.len() > self.limit - self.bytes.len() {
            return Err(io::ErrorKind::WriteZero.into());
        }
        let length = self.bytes.len() + bytes.len();
        let capacity = self.bytes.capacity();
        if length > capacity {
            let capacity = (capacity * 2).max(length).min(self.limit);
            self.bytes.reserve_exact(capacity - self.bytes.len());
        }
        self.bytes.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

#[cfg(test)]
#[path = "_tests_/stylesheet_text_tests.rs"]
mod stylesheet_text_tests;

#[cfg(test)]
#[path = "_tests_/stylesheet_cache_tests.rs"]
mod stylesheet_cache_tests;
