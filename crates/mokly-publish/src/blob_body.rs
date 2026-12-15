//! Prepare an immutable Blob request body for one Plan round.

use std::io::Write;

use bytes::Bytes;
use flate2::{Compression, GzBuilder};
use tokio_util::task::AbortOnDropHandle;

use crate::error::{Error, InternalError, Result};
use crate::http::Encoding;
use crate::runtime::Cancellation;
use crate::snapshot::Blob;

/// Encode a file when gzip produces a strictly smaller request body.
pub(crate) fn encode(bytes: &Bytes) -> Result<(Bytes, Encoding)> {
    let mut encoder = GzBuilder::new()
        .mtime(0)
        .write(Vec::new(), Compression::default());
    if let Err(source) = encoder.write_all(bytes) {
        return Err(Error::Internal(InternalError::Encoding { source }));
    }
    let compressed = match encoder.finish() {
        Ok(bytes) => bytes,
        Err(source) => return Err(Error::Internal(InternalError::Encoding { source })),
    };
    if compressed.len() < bytes.len() {
        Ok((compressed.into(), Encoding::Gzip))
    } else {
        Ok((bytes.clone(), Encoding::Identity))
    }
}

/// Read and prepare a Blob once, off the async runtime's worker threads.
pub(crate) async fn prepare(
    blob: Blob,
    encoding: Encoding,
    cancellation: &dyn Cancellation,
) -> Result<(Bytes, Encoding)> {
    let blob = match (blob, encoding) {
        (Blob::Rebuilt(bytes), Encoding::Identity) => return Ok((bytes, encoding)),
        (blob, _) => blob,
    };
    let task = AbortOnDropHandle::new(tokio::task::spawn_blocking(move || {
        let bytes = blob.read()?;
        match encoding {
            Encoding::Identity => Ok((bytes, Encoding::Identity)),
            Encoding::Gzip => encode(&bytes),
        }
    }));
    tokio::select! {
        biased;
        () = cancellation.cancelled() => Err(Error::Cancelled),
        result = task => match result {
            Ok(result) => result,
            Err(source) => Err(Error::Internal(InternalError::BlockingTask { source })),
        },
    }
}
