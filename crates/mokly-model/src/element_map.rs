//! Element map records, hashes, and validation.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::element_map_decode::{check_version, decode};
use crate::element_map_memory::{MemoryLease, MemoryLimit};
use crate::element_map_validation::validate;
use crate::element_map_wire::{
    deserialize_integer, deserialize_optional_integer, deserialize_region_kind, deserialize_source,
};
use crate::output::validation::FILE_LIMIT;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;

#[doc(hidden)]
pub use crate::element_map_memory::LookupMemoryStats;
pub use crate::element_map_memory::{LOOKUP_MEMORY_BUDGET, LookupBudget};

pub(super) const BOUNDARY: &str = "element map";

/// Maximum number of elements in a complete element map.
pub const MAX_ELEMENTS: usize = 1_000_000;

/// A numbered view of the elements under one document's body.
#[derive(Clone, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ElementMapV1 {
    /// Element map schema version.
    #[serde(deserialize_with = "deserialize_integer")]
    #[ts(type = "1")]
    pub schema_version: u32,
    /// Number of elements, at most 1,000,000.
    #[serde(deserialize_with = "deserialize_integer")]
    pub count: usize,
    /// FNV-1a checksum of the tag digests in element order.
    #[serde(deserialize_with = "deserialize_integer")]
    pub tag_checksum: u32,
    /// Unique strings in order of first use.
    pub strings: Vec<String>,
    /// Regions in usage range order.
    pub regions: Vec<ElementRegion>,
    /// Elements in tree order.
    pub rows: Vec<ElementRow>,
}

/// An element in body tree order.
#[derive(Clone, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
pub struct ElementRow(
    /// Local tag name index in the string table.
    #[serde(deserialize_with = "deserialize_integer")]
    pub usize,
    /// Namespace number, with HTML at 0, SVG at 1, and MathML at 2.
    #[serde(deserialize_with = "deserialize_integer")]
    #[ts(type = "0 | 1 | 2")]
    pub u8,
    /// Parent element number, absent for a child of the body.
    #[serde(deserialize_with = "deserialize_optional_integer")]
    pub Option<usize>,
    /// Owning region index, absent outside all ownership regions.
    #[serde(deserialize_with = "deserialize_optional_integer")]
    pub Option<usize>,
    /// Authored id index in the string table.
    #[serde(deserialize_with = "deserialize_optional_integer")]
    pub Option<usize>,
    /// Authored class value index in the string table.
    #[serde(deserialize_with = "deserialize_optional_integer")]
    pub Option<usize>,
    /// Authored HTML start tag location, when available.
    #[serde(deserialize_with = "deserialize_source")]
    pub Option<ElementSource>,
    /// FNV-1a digest of the element's normalized own text.
    #[serde(deserialize_with = "deserialize_integer")]
    pub u32,
);

/// A repository-relative source location for an authored start tag.
#[derive(Clone, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
pub struct ElementSource(
    /// Source path index in the string table.
    #[serde(deserialize_with = "deserialize_integer")]
    pub usize,
    /// One-based line.
    #[serde(deserialize_with = "deserialize_integer")]
    pub usize,
    /// One-based column.
    #[serde(deserialize_with = "deserialize_integer")]
    pub usize,
);

/// One physical placement of a logical region.
#[derive(Clone, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
pub struct ElementRegion(
    /// Kind of ownership region.
    #[serde(deserialize_with = "deserialize_region_kind")]
    pub ElementRegionKind,
    /// Instance or slot key, absent for the root.
    pub Option<String>,
    /// Position of a region that holds no numbered element.
    pub Option<ElementPlace>,
);

/// The location of a region with no numbered elements.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Deserialize, Serialize, TS)]
pub struct ElementPlace(
    /// Nearest numbered ancestor, absent when the place is under the body.
    #[serde(deserialize_with = "deserialize_optional_integer")]
    pub Option<usize>,
    /// Number of numbered children of that parent before the region.
    #[serde(deserialize_with = "deserialize_integer")]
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

/// An element map validated by [`read`].
#[derive(Debug)]
pub struct CheckedElementMap {
    map: ElementMapV1,
    leases: [MemoryLease; 4],
}

impl CheckedElementMap {
    pub(super) fn new(map: ElementMapV1, leases: [MemoryLease; 4]) -> Self {
        Self { map, leases }
    }

    /// Borrow the validated element map records.
    pub fn as_map(&self) -> &ElementMapV1 {
        &self.map
    }

    /// Check that these records were reserved on the supplied lookup budget.
    #[doc(hidden)]
    pub fn is_charged_to(&self, budget: &LookupBudget) -> bool {
        self.leases[0].is_for(budget)
    }
}

/// Validate element map bytes and return the checked records.
///
/// Check the byte limit before parsing JSON, then check the version before decoding records.
/// Return [`ReadError::TooLarge`] if the lookup cannot reserve the reader's memory.
pub fn read(bytes: &[u8], budget: &mut LookupBudget) -> Result<CheckedElementMap, ReadError> {
    if bytes.len() > FILE_LIMIT {
        return Err(contract(ContractViolation::ElementMapSize));
    }
    let Ok(text) = str::from_utf8(bytes) else {
        return Err(contract(ContractViolation::ElementShape));
    };
    if !text
        .trim_start_matches([' ', '\t', '\n', '\r'])
        .starts_with('{')
    {
        return Err(contract(ContractViolation::ElementShape));
    }
    check_version(text, budget)?;
    let checked = decode(text, budget)?;
    validate(&checked.map, budget)?;
    Ok(checked)
}

impl From<MemoryLimit> for ReadError {
    fn from(_: MemoryLimit) -> Self {
        too_large()
    }
}

pub(super) fn too_large() -> ReadError {
    ReadError::TooLarge { boundary: BOUNDARY }
}

pub(super) fn contract(message: ContractViolation) -> ReadError {
    ReadError::Contract {
        boundary: BOUNDARY,
        message,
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

/// Hash the UTF-8 bytes of a tag name.
pub fn tag_digest(tag: &str) -> u32 {
    fnv1a(FNV1A_OFFSET_BASIS, tag.as_bytes())
}

/// Extend the tag checksum with the four little-endian bytes of one tag digest.
pub fn extend_tag_checksum(hash: u32, digest: u32) -> u32 {
    fnv1a(hash, &digest.to_le_bytes())
}

#[cfg(test)]
#[path = "_tests_/element_map_encoder_tests.rs"]
mod element_map_encoder_tests;
#[cfg(test)]
#[path = "_tests_/element_map_reader_tests.rs"]
mod element_map_reader_tests;
