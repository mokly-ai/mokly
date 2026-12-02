//! Element map records and the hashes shared by map producers and readers.

use std::io::{self, Write};
use std::iter;
use std::sync::Arc;

use serde::ser::SerializeStruct;
use serde::{Deserialize, Serialize, Serializer};
use serde_json::value::RawValue;
use ts_rs::TS;

use crate::readers::ReadError;
use crate::versions::ELEMENT_MAP;

/// Maximum number of elements in a complete element map.
pub const MAX_ELEMENTS: usize = 1_000_000;

/// A numbered view of the elements under one document's body.
#[derive(Clone, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ElementMapV1 {
    /// Element map schema version.
    #[ts(type = "1")]
    pub schema_version: u32,
    /// Number of elements, at most 1,000,000.
    pub count: usize,
    /// FNV-1a checksum of the tags in element order.
    pub tag_checksum: u32,
    /// Unique strings in order of first use.
    pub strings: Vec<String>,
    /// Regions in usage range order.
    pub regions: Vec<ElementRegion>,
    /// Elements in tree order.
    pub rows: Vec<ElementRow>,
}

impl ElementMapV1 {
    /// Encode a map as canonical JSON, including its final newline, within the byte limit.
    pub fn encode_canonical(&self, byte_limit: usize) -> Option<Arc<[u8]>> {
        let map = CanonicalMap(self);
        let mut counter = ByteCounter {
            len: 0,
            limit: byte_limit,
        };
        write_map(&map, &mut counter)?;

        let mut bytes: Arc<[u8]> = iter::repeat_n(0, counter.len).collect();
        let mut remaining = Arc::get_mut(&mut bytes)?;
        write_map(&map, &mut remaining)?;
        remaining.is_empty().then_some(bytes)
    }
}

/// Serialize the typed map in canonical key order.
struct CanonicalMap<'a>(&'a ElementMapV1);

impl Serialize for CanonicalMap<'_> {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut map = serializer.serialize_struct("ElementMapV1", 6)?;
        map.serialize_field("count", &self.0.count)?;
        map.serialize_field("regions", &self.0.regions)?;
        map.serialize_field("rows", &self.0.rows)?;
        map.serialize_field("schemaVersion", &self.0.schema_version)?;
        map.serialize_field("strings", &self.0.strings)?;
        map.serialize_field("tagChecksum", &self.0.tag_checksum)?;
        map.end()
    }
}

fn write_map(map: &CanonicalMap<'_>, mut writer: impl Write) -> Option<()> {
    serde_json::to_writer(&mut writer, map).ok()?;
    writer.write_all(b"\n").ok()
}

struct ByteCounter {
    len: usize,
    limit: usize,
}

impl Write for ByteCounter {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let Some(len) = self
            .len
            .checked_add(bytes.len())
            .filter(|&len| len <= self.limit)
        else {
            return Err(io::ErrorKind::FileTooLarge.into());
        };
        self.len = len;
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// An element in body tree order.
#[derive(Clone, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
pub struct ElementRow(
    /// Local tag name index in the string table.
    pub usize,
    /// Namespace number, with HTML at 0, SVG at 1, and MathML at 2.
    #[ts(type = "0 | 1 | 2")]
    pub u8,
    /// Parent element number, absent for a child of the body.
    pub Option<usize>,
    /// Owning region index, absent outside all ownership regions.
    pub Option<usize>,
    /// Authored id index in the string table.
    pub Option<usize>,
    /// Authored class value index in the string table.
    pub Option<usize>,
    /// Authored HTML start tag location, when available.
    pub Option<ElementSource>,
    /// FNV-1a digest of the element's normalized own text.
    pub u32,
);

/// A repository-relative source location for an authored start tag.
#[derive(Clone, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
pub struct ElementSource(
    /// Source path index in the string table.
    pub usize,
    /// One-based line.
    pub usize,
    /// One-based column.
    pub usize,
);

/// One physical placement of a logical region.
#[derive(Clone, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
pub struct ElementRegion(
    /// Kind of ownership region.
    pub ElementRegionKind,
    /// Instance or slot key, absent for the root.
    pub Option<String>,
    /// Zero-based placement among ranges of the same kind and key.
    pub usize,
);

/// Ownership kinds recorded in the element map.
#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum ElementRegionKind {
    /// Root of a component view.
    Root,
    /// Placement of an instance.
    Instance,
    /// Placement of a supplied slot.
    Slot,
}

/// Read the map version before decoding the element map records.
pub fn read(bytes: &[u8]) -> Result<ElementMapV1, ReadError> {
    let version: Version<'_> = decode(bytes)?;
    let received = version
        .schema_version
        .and_then(|raw| serde_json::from_str(raw.get()).ok());
    if received != Some(u64::from(ELEMENT_MAP)) {
        return Err(ReadError::Version {
            boundary: "element map",
            expected: ELEMENT_MAP,
            received,
        });
    }
    decode(bytes)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Version<'a> {
    #[serde(borrow)]
    schema_version: Option<&'a RawValue>,
}

fn decode<'a, T: Deserialize<'a>>(bytes: &'a [u8]) -> Result<T, ReadError> {
    match serde_json::from_slice(bytes) {
        Ok(decoded) => Ok(decoded),
        Err(source) => Err(ReadError::Invalid {
            boundary: "element map",
            source,
        }),
    }
}

/// Initial value for a tag checksum or text digest.
pub const FNV1A_OFFSET_BASIS: u32 = 2_166_136_261;

/// Extend a 32-bit FNV-1a hash with bytes.
#[inline]
pub fn fnv1a(hash: u32, bytes: &[u8]) -> u32 {
    bytes.iter().fold(hash, |hash, &byte| {
        (hash ^ u32::from(byte)).wrapping_mul(16_777_619)
    })
}

/// Append a tag and its zero separator to a tag checksum.
pub fn checksum_tag(hash: u32, tag: &str) -> u32 {
    fnv1a(fnv1a(hash, tag.as_bytes()), b"\0")
}

#[cfg(test)]
#[path = "_tests_/element_map_encoder_tests.rs"]
mod element_map_encoder_tests;
#[cfg(test)]
#[path = "_tests_/element_map_reader_tests.rs"]
mod element_map_reader_tests;
