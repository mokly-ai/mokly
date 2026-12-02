//! The cloud's own frame probe, served in place of each uploaded copy.
//!
//! Published pages load the probe from one fixed path. Serving the probe of
//! this deploy lets every publication talk to the current viewer without a
//! republish, because the rest of each page is data.

use std::fs;
use std::future;
use std::path::Path;

use bytes::Bytes;
use futures_util::stream;
use mkc_domain::blob::{BlobHash, BlobKey};
use mkc_file_store_interface::stream::{BlobBody, BlobStream, ByteRange};
use uuid::Uuid;

use crate::error::{ErrorResultExt, Result};

/// The archive path of the frame probe in every publication.
pub(crate) const PATH: &str = "mokly-viewer/client/frame-probe.js";

/// The probe bytes and the key that names them in ETags and digest checks.
#[derive(Clone)]
pub(crate) struct FrameProbe {
    bytes: Bytes,
    key: BlobKey,
}

impl FrameProbe {
    pub(crate) fn new(bytes: Bytes) -> Self {
        Self {
            key: BlobKey {
                hash: BlobHash::digest(&bytes),
                incarnation: Uuid::nil(),
            },
            bytes,
        }
    }

    /// Read the probe once at startup. A missing setting, an unreadable file
    /// or an empty file keeps the uploaded copies, with one warning.
    pub(crate) fn load(path: Option<&Path>) -> Option<Self> {
        let Some(path) = path else {
            tracing::warn!("MKC_FRAME_PROBE_FILE is not set; serving uploaded frame probes");
            return None;
        };
        match fs::read(path) {
            Ok(bytes) if !bytes.is_empty() => {
                let probe = Self::new(Bytes::from(bytes));
                tracing::info!(path = %path.display(), hash = %probe.key.hash, "Serving the cloud frame probe");
                Some(probe)
            }
            Ok(_) => {
                tracing::warn!(path = %path.display(), "Frame probe file is empty; serving uploaded frame probes");
                None
            }
            Err(error) => {
                tracing::warn!(path = %path.display(), ?error, "Frame probe file is unreadable; serving uploaded frame probes");
                None
            }
        }
    }

    pub(crate) fn key(&self) -> &BlobKey {
        &self.key
    }

    pub(crate) fn size(&self) -> i64 {
        self.bytes.len() as i64
    }

    /// The whole probe, or one range that the caller selected against its size.
    pub(crate) fn stream(&self, range: Option<ByteRange>) -> Result<BlobStream> {
        let length = self.bytes.len() as u64;
        let Some(range) = range else {
            return BlobStream::full(&self.key, length, once(self.bytes.clone()))
                .context("open the cloud frame probe");
        };
        let start = usize::try_from(range.start()).context("start frame probe range")?;
        let end = usize::try_from(range.end() + 1).context("end frame probe range")?;
        BlobStream::ranged(length, range, once(self.bytes.slice(start..end)))
            .context("open a cloud frame probe range")
    }
}

fn once(bytes: Bytes) -> BlobBody {
    Box::pin(stream::once(future::ready(Ok(bytes))))
}

#[cfg(test)]
#[path = "_tests_/frame_probe_tests.rs"]
mod tests;
