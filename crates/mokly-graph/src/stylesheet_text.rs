//! Bounded storage for the generated stylesheets of one render generation.

use std::collections::{BTreeMap, btree_map::Entry};
use std::fmt;
use std::io::{Read, Write};
use std::mem;
use std::sync::Arc;

use flate2::Compression;
use flate2::read::ZlibDecoder;
use flate2::write::ZlibEncoder;
use mokly_model::material;

const DEFAULT_LIMIT: usize = 64 * 1024 * 1024;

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
        let Entry::Vacant(entry) = self.texts.entry(route.to_owned()) else {
            return;
        };
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::fast());
        if encoder.write_all(css.as_bytes()).is_err() {
            return;
        }
        let Ok(encoded) = encoder.finish() else {
            return;
        };
        let digest = material::digest(css.as_bytes());
        let charge =
            mem::size_of::<(String, KeptStylesheet)>() + route.len() + encoded.len() + digest.len();
        if charge > self.limit - self.bytes {
            return;
        }
        entry.insert(KeptStylesheet {
            digest,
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

#[cfg(test)]
#[path = "_tests_/stylesheet_text_tests.rs"]
mod stylesheet_text_tests;
