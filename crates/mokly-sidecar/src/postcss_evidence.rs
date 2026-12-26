//! Exact observed PostCSS bytes are independent of watch dependency declarations.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Identity obtained from the open descriptor that supplied the observed bytes.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[ts(rename = "PostcssFileIdentity")]
pub struct FileIdentity {
    /// Native device and file identifier, represented without number precision loss.
    pub object: String,
    /// A resolved name whose metadata matches the open descriptor, when available.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub canonical: Option<String>,
}

/// A whole-file read witness; a path alone and a partial read cannot create one.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(tag = "kind", rename_all = "kebab-case")]
#[ts(rename = "PostcssRead")]
pub enum Read {
    /// Hash computed before delivering the complete raw buffer to its consumer.
    WholeFile {
        /// File name used by the read, in the path space of the reply.
        path: String,
        /// SHA-256 of the delivered raw bytes, before decoding or compilation.
        digest: String,
        /// Descriptor identity when the read boundary exposes it.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        identity: Option<FileIdentity>,
    },
    /// Hash of exactly one delivered byte range, without claiming unread bytes.
    ByteRange {
        /// Absolute child-side name associated with the opened descriptor.
        path: String,
        /// SHA-256 of the delivered range before caller buffer mutation.
        digest: String,
        /// Zero-based byte position. Node emits only exactly representable values.
        #[ts(type = "number")]
        offset: u64,
        /// Number of bytes delivered by this observation.
        #[ts(type = "number")]
        length: u64,
        /// Number of bytes that the read asked for. Absent when it asked for the rest of the
        /// file. It equals `length` when the sidecar could not follow the request.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[ts(optional, type = "number")]
        requested: Option<u64>,
        /// Descriptor identity when the read boundary exposes it.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        identity: Option<FileIdentity>,
    },
}

/// A child context's cumulative observations, included atomically with each result.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[ts(rename = "PostcssEvidence")]
pub struct Evidence {
    /// Never inferred from the number of observed paths.
    pub coverage: String,
    /// All distinct whole-file versions delivered during this context.
    pub reads: Vec<Read>,
    /// Known module input names, including modules with no byte observation.
    pub modules: Vec<String>,
    /// Candidates of synchronous path requires that gave no file.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub absent: Vec<String>,
}

impl Default for Evidence {
    fn default() -> Self {
        Self {
            coverage: "incomplete".into(),
            reads: Vec::new(),
            modules: Vec::new(),
            absent: Vec::new(),
        }
    }
}

impl Evidence {
    /// Payload metadata charged to the existing PostCSS result cache.
    pub fn retained_bytes(&self) -> usize {
        self.coverage.capacity()
            + self.reads.capacity() * size_of::<Read>()
            + self
                .reads
                .iter()
                .map(|read| match read {
                    Read::WholeFile {
                        path,
                        digest,
                        identity,
                    }
                    | Read::ByteRange {
                        path,
                        digest,
                        identity,
                        ..
                    } => {
                        path.capacity()
                            + digest.capacity()
                            + identity.as_ref().map_or(0, |identity| {
                                identity.object.capacity()
                                    + identity.canonical.as_ref().map_or(0, String::capacity)
                            })
                    }
                })
                .sum::<usize>()
            + [&self.modules, &self.absent]
                .into_iter()
                .map(|names| {
                    names.capacity() * size_of::<String>()
                        + names.iter().map(String::capacity).sum::<usize>()
                })
                .sum::<usize>()
    }
}
