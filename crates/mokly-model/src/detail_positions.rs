//! Positions in the three record tables of an entry detail file.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// An instance position. The `__detailPositionBrand` field is for the TypeScript compiler only.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(transparent)]
#[ts(type = "number & { readonly __detailPositionBrand: \"instance\" }")]
pub struct InstancePosition(
    /// Zero-based position in `records.instances`.
    pub usize,
);

/// A slot position. The `__detailPositionBrand` field is for the TypeScript compiler only.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(transparent)]
#[ts(type = "number & { readonly __detailPositionBrand: \"slot\" }")]
pub struct SlotPosition(
    /// Zero-based position in `records.slots`.
    pub usize,
);

/// A range position. The `__detailPositionBrand` field is for the TypeScript compiler only.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(transparent)]
#[ts(type = "number & { readonly __detailPositionBrand: \"range\" }")]
pub struct RangePosition(
    /// Zero-based position in `records.ranges`.
    pub usize,
);
