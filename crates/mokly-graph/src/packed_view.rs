//! Packed document data retained by a comparison capture.

use std::mem;

use mokly_catalogue::diagnostic::Warning;
use mokly_html::composition::Composed;
use mokly_html::links::Reference;
use mokly_model::usage::CatalogueUsage;
use serde::{Deserialize, Serialize};

use crate::allocation::{ExactBytes, block_bytes};
use crate::cache::Artifact;
use crate::document_annotations::ReferenceRecord;
use crate::document_codec::{EncodedView, RestoredPayload, restore_payload};
use crate::document_error::Result;
use crate::document_metadata::{DocumentMetadata, Metadata};
use crate::packed_records;
use crate::packed_usage::UsageRecord;

/// A captured view with independent payload and document facts buffers.
pub struct PackedView {
    payload: ExactBytes,
    bytes_len: usize,
    tree_len: usize,
    elements_len: usize,
    record_count: usize,
    content_type: Box<str>,
    document: Option<PackedDocument>,
}

struct PackedDocument {
    facts: ExactBytes,
    warnings: Box<[Warning]>,
}

#[derive(Deserialize, Serialize)]
struct DocumentFacts {
    usage: UsageRecord,
    resources: Vec<String>,
    components: Vec<String>,
    links: Vec<ReferenceRecord>,
}

impl PackedView {
    /// Pack an encoded document for capture.
    pub fn pack(view: EncodedView) -> Result<Self> {
        let EncodedView {
            payload,
            bytes_len,
            tree_len,
            elements_len,
            record_count,
            metadata:
                Metadata {
                    content_type,
                    document,
                },
            metadata_bytes: _,
        } = view;
        let document = document.map(PackedDocument::pack).transpose()?;
        Ok(Self {
            payload: ExactBytes::copy_from(payload.as_ref()),
            bytes_len,
            tree_len,
            elements_len,
            record_count,
            content_type: Box::from(content_type.as_str()),
            document,
        })
    }

    /// Length of the compressed document, tree, and map payload.
    pub fn bytes(&self) -> usize {
        self.payload.len()
    }

    /// Decode the document's usage from its facts buffer, if present.
    pub fn usage(&self) -> Result<Option<CatalogueUsage>> {
        let Some(document) = &self.document else {
            return Ok(None);
        };
        let facts: DocumentFacts = packed_records::unpack(&document.facts)?;
        Ok(Some(facts.usage.into()))
    }

    /// Restore exact bytes, tree annotations, the optional map, and document metadata.
    pub fn restore(&self) -> Result<Artifact> {
        let RestoredPayload {
            bytes,
            tree,
            elements,
        } = restore_payload(
            self.payload.as_ref(),
            self.bytes_len,
            self.tree_len,
            self.record_count,
            self.elements_len,
        )?;
        let document = if let Some(document) = &self.document {
            let DocumentFacts {
                usage,
                resources,
                components,
                links,
            } = packed_records::unpack(&document.facts)?;
            Some(Composed {
                tree,
                usage: usage.into(),
                warnings: document.warnings.to_vec(),
                resources,
                components,
                links: links.into_iter().map(Reference::from).collect(),
            })
        } else {
            None
        };
        Ok(Artifact {
            bytes,
            elements,
            content_type: self.content_type.to_string(),
            fragment: None,
            document,
        })
    }

    /// Charge the inline view and all of its allocated blocks.
    pub fn retained_bytes(&self) -> usize {
        mem::size_of::<Self>()
            + self.payload.retained_bytes()
            + block_bytes(self.content_type.len())
            + self.document.as_ref().map_or(0, |document| {
                document.facts.retained_bytes() + packed_records::warning_bytes(&document.warnings)
            })
    }
}

impl PackedDocument {
    fn pack(metadata: DocumentMetadata) -> Result<Self> {
        let DocumentMetadata {
            usage,
            warnings,
            resources,
            components,
            links,
        } = metadata;
        let facts = packed_records::pack(&DocumentFacts {
            usage: usage.into(),
            resources,
            components,
            links,
        })?;
        Ok(Self {
            facts,
            warnings: Box::from(warnings.as_slice()),
        })
    }
}
