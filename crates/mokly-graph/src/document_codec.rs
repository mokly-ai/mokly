//! Lossless compressed documents shared by render-cache eviction and comparison capture.

use std::io::{self, BufWriter, Read, Write};
use std::mem;
use std::sync::Arc;

use flate2::Compression;
use flate2::bufread::ZlibDecoder;
use flate2::write::ZlibEncoder;
use mokly_html::tree::Node;
use serde::Serialize;

use crate::cache::Artifact;
use crate::comparison_proof::ContentIdentity;
use crate::document_error::{CodecInternalError, CodecResult, Result};
use crate::document_identity::IdentityWriter;
use crate::document_metadata::Metadata;
use crate::document_nodes::{self, FlatNode};
use crate::document_weight;
use crate::document_writer::TreeWriter;
use crate::export_memory::{ExportBuffer, ExportObserver};

#[derive(Serialize)]
pub(crate) struct Payload {
    pub(crate) tree: Vec<FlatNode>,
}

impl Payload {
    pub(crate) fn capture(artifact: &Artifact, observer: Option<&dyn ExportObserver>) -> Self {
        Self {
            tree: artifact
                .document
                .as_ref()
                .map_or_else(Vec::new, |document| {
                    document_nodes::flatten_observed(&document.tree, observer)
                }),
        }
    }

    pub(crate) fn write(
        &self,
        artifact: &Artifact,
        writer: &mut dyn Write,
    ) -> Result<(usize, usize)> {
        writer.write_all(&artifact.bytes).codec()?;
        let tree_len = {
            let mut counter = TreeWriter::new(writer);
            postcard::to_io(self, &mut counter).codec()?;
            counter.bytes
        };
        if let Some(elements) = &artifact.elements {
            writer.write_all(elements).codec()?;
        }
        writer.flush().codec()?;
        Ok((tree_len, self.tree.len()))
    }
}

/// Immutable compressed document, tree, and map with Rust metadata outside the codec.
pub struct EncodedView {
    pub(crate) payload: Box<[u8]>,
    pub(crate) bytes_len: usize,
    pub(crate) tree_len: usize,
    /// Zero means the document has no element map.
    pub(crate) elements_len: usize,
    pub(crate) record_count: usize,
    pub(crate) metadata: Metadata,
    pub(crate) metadata_bytes: usize,
}

impl EncodedView {
    /// Encode one validated document and retain its complete metadata.
    pub fn encode(artifact: &Artifact) -> Result<Self> {
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::fast());
        let (tree_len, record_count) = {
            let mut writer = BufWriter::new(&mut encoder);
            Payload::capture(artifact, None).write(artifact, &mut writer)?
        };
        Ok(Self::from_payload(
            artifact,
            Metadata::capture(artifact),
            encoder.finish().codec()?,
            tree_len,
            record_count,
            None,
        ))
    }

    /// Encode and hash exact bytes, annotated flat records, and all retained metadata.
    /// Only the caller retains the identity; ordinary cache encoding adds no digest.
    pub fn encode_identified(artifact: &Artifact) -> Result<(Self, ContentIdentity)> {
        let metadata = Metadata::capture(artifact);
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::fast());
        let (tree_len, record_count, identity) = {
            let mut writer = IdentityWriter::new(&mut encoder, artifact);
            let (tree_len, record_count) = {
                let mut buffered = BufWriter::new(&mut writer);
                Payload::capture(artifact, None).write(artifact, &mut buffered)?
            };
            (tree_len, record_count, writer.finish(tree_len, &metadata)?)
        };
        Ok((
            Self::from_payload(
                artifact,
                metadata,
                encoder.finish().codec()?,
                tree_len,
                record_count,
                None,
            ),
            identity,
        ))
    }

    /// Hash a checked artifact through the same lossless codec input as capture.
    pub fn comparison_identity(artifact: &Artifact) -> Result<ContentIdentity> {
        let metadata = Metadata::capture(artifact);
        let mut sink = io::sink();
        let mut writer = IdentityWriter::new(&mut sink, artifact);
        let (tree_len, _) = {
            let mut buffered = BufWriter::new(&mut writer);
            Payload::capture(artifact, None).write(artifact, &mut buffered)?
        };
        writer.finish(tree_len, &metadata)
    }

    /// Reuse a charged cache encoder, including its serialization buffer.
    pub(crate) fn encode_pooled(
        artifact: &Artifact,
        writer: &mut BufWriter<ZlibEncoder<Vec<u8>>>,
    ) -> Result<Self> {
        let result = Payload::capture(artifact, None).write(artifact, writer);
        if result.is_err() {
            writer.flush().codec()?;
        }
        let payload = writer.get_mut().reset(Vec::new()).codec()?;
        let (tree_len, record_count) = result?;
        Ok(Self::from_payload(
            artifact,
            Metadata::capture(artifact),
            payload,
            tree_len,
            record_count,
            None,
        ))
    }

    pub(crate) fn from_payload(
        artifact: &Artifact,
        metadata: Metadata,
        payload: Vec<u8>,
        tree_len: usize,
        record_count: usize,
        observer: Option<&dyn ExportObserver>,
    ) -> Self {
        let payload = payload.into_boxed_slice();
        if let Some(observer) = observer {
            observer.bytes(ExportBuffer::Compressed, payload.len());
        }
        Self {
            payload,
            bytes_len: artifact.bytes.len(),
            tree_len,
            elements_len: artifact.elements.as_deref().map_or(0, <[u8]>::len),
            record_count,
            metadata,
            metadata_bytes: artifact.document.as_ref().map_or(0, |document| {
                document_weight::metadata_observed(document, observer)
            }),
        }
    }

    /// Encoded document, tree, and map payload length.
    pub fn bytes(&self) -> usize {
        self.payload.len()
    }

    /// Conservative charge for payload, metadata, and container storage.
    pub fn retained_bytes(&self) -> usize {
        mem::size_of::<Self>()
            + self.payload.len()
            + self.metadata.content_type.capacity()
            + self.metadata_bytes
    }

    /// Restore exact bytes and annotations without parsing authored HTML.
    pub fn restore(&self) -> Result<Artifact> {
        let RestoredPayload {
            bytes,
            tree,
            elements,
        } = restore_payload(
            &self.payload,
            self.bytes_len,
            self.tree_len,
            self.record_count,
            self.elements_len,
        )?;
        Ok(Artifact {
            bytes,
            elements,
            content_type: self.metadata.content_type.clone(),
            fragment: None,
            document: self.metadata.restore(tree),
        })
    }
}

/// The decoded sections shared by both document restore paths.
pub(crate) struct RestoredPayload {
    pub(crate) bytes: Vec<u8>,
    pub(crate) tree: Vec<Node>,
    pub(crate) elements: Option<Arc<[u8]>>,
}

/// Restore document bytes, trusted flat tree records, and the optional map in one decode.
pub(crate) fn restore_payload(
    payload: &[u8],
    bytes_len: usize,
    tree_len: usize,
    record_count: usize,
    elements_len: usize,
) -> Result<RestoredPayload> {
    let mut decoder = ZlibDecoder::new(payload);
    let mut bytes = vec![0; bytes_len];
    decoder.read_exact(&mut bytes).codec()?;
    let records = {
        let mut tree = vec![0; tree_len];
        decoder.read_exact(&mut tree).codec()?;
        let (count, mut remaining) = postcard::take_from_bytes::<usize>(&tree).codec()?;
        if count != record_count {
            return Err(CodecInternalError::InvalidLength.into());
        }
        let mut records = Vec::with_capacity(record_count);
        for _ in 0..record_count {
            let (record, rest) = postcard::take_from_bytes::<FlatNode>(remaining).codec()?;
            records.push(record);
            remaining = rest;
        }
        if !remaining.is_empty() {
            return Err(CodecInternalError::InvalidLength.into());
        }
        records
    };
    let elements = if elements_len == 0 {
        None
    } else {
        let mut map = vec![0; elements_len];
        decoder.read_exact(&mut map).codec()?;
        Some(map.into())
    };
    if decoder.read(&mut [0]).codec()? != 0 || !decoder.get_ref().is_empty() {
        return Err(CodecInternalError::InvalidLength.into());
    }
    Ok(RestoredPayload {
        bytes,
        tree: document_nodes::restore(records)?,
        elements,
    })
}

#[cfg(test)]
#[path = "_tests_/document_codec_tests.rs"]
pub(crate) mod document_codec_tests;

#[cfg(test)]
#[path = "_tests_/document_damage_tests.rs"]
mod document_damage_tests;

#[cfg(test)]
#[path = "_tests_/document_optional_tests.rs"]
mod document_optional_tests;

#[cfg(test)]
#[path = "_tests_/document_identity_tests.rs"]
mod document_identity_tests;

#[cfg(test)]
#[path = "_tests_/document_persistence_tests.rs"]
mod document_persistence_tests;
