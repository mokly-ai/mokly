//! The cloud's own frame probe, served in place of each uploaded copy.
//!
//! Published pages load the probe from one fixed path. Serving the probe of
//! this deploy lets every publication talk to the current viewer without a
//! republish, because the rest of each page is data.

use std::path::{Path, PathBuf};
use std::{fs, io};

use bytes::Bytes;
use mkc_domain::blob::{BlobHash, BlobKey};
use mkc_file_store_interface::stream::{BlobStream, ByteRange};
use thiserror::Error as ThisError;
use uuid::Uuid;

use crate::delivery;
use crate::error::{Error, Result};

/// The archive path of the frame probe in every publication.
pub(crate) const PATH: &str = "mokly-viewer/client/frame-probe.js";

/// Why the server has no probe of its own.
#[derive(Debug, ThisError)]
pub(crate) enum ProbeProblem {
    #[error("[mkc-catalogue-server/frame_probe] MKC_FRAME_PROBE_FILE is not set")]
    Unset,
    #[error("[mkc-catalogue-server/frame_probe] the frame probe file {} is empty", path.display())]
    Empty { path: PathBuf },
    #[error("[mkc-catalogue-server/frame_probe] the frame probe file {} is unreadable: {source}", path.display())]
    Unreadable { path: PathBuf, source: io::Error },
}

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

    /// Read the probe once at startup. When `required`, a missing setting, an
    /// unreadable file or an empty file stops startup. Otherwise the server
    /// warns once and serves the uploaded copies.
    pub(crate) fn load(path: Option<&Path>, required: bool) -> Result<Option<Self>> {
        let problem = match path {
            None => ProbeProblem::Unset,
            Some(path) => match fs::read(path) {
                Ok(bytes) if !bytes.is_empty() => {
                    let probe = Self::new(Bytes::from(bytes));
                    tracing::info!(path = %path.display(), hash = %probe.key.hash, "Serving the cloud frame probe");
                    return Ok(Some(probe));
                }
                Ok(_) => ProbeProblem::Empty {
                    path: path.to_owned(),
                },
                Err(source) => ProbeProblem::Unreadable {
                    path: path.to_owned(),
                    source,
                },
            },
        };
        if required {
            return Err(Error::internal(problem));
        }
        tracing::warn!(%problem, "Serving uploaded frame probes");
        Ok(None)
    }

    pub(crate) fn key(&self) -> &BlobKey {
        &self.key
    }

    pub(crate) fn size(&self) -> i64 {
        self.bytes.len() as i64
    }

    /// The whole probe, or one range that the caller selected against its size.
    pub(crate) fn stream(&self, range: Option<ByteRange>) -> Result<BlobStream> {
        delivery::memory_stream(
            &self.key,
            self.bytes.len() as u64,
            range,
            self.bytes.clone(),
        )
    }
}

#[cfg(test)]
#[path = "_tests_/frame_probe_tests.rs"]
mod tests;
