//! Positions in the three record tables of an entry detail file.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::json_integer::deserialize_integer;

/// An instance position. The `__detailPositionBrand` field is for the TypeScript compiler only.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(transparent)]
#[ts(type = "number & { readonly __detailPositionBrand: \"instance\" }")]
pub struct InstancePosition(
    /// Zero-based position in `records.instances`.
    #[serde(deserialize_with = "deserialize_integer")]
    pub usize,
);

/// A slot position. The `__detailPositionBrand` field is for the TypeScript compiler only.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(transparent)]
#[ts(type = "number & { readonly __detailPositionBrand: \"slot\" }")]
pub struct SlotPosition(
    /// Zero-based position in `records.slots`.
    #[serde(deserialize_with = "deserialize_integer")]
    pub usize,
);

/// A range position. The `__detailPositionBrand` field is for the TypeScript compiler only.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(transparent)]
#[ts(type = "number & { readonly __detailPositionBrand: \"range\" }")]
pub struct RangePosition(
    /// Zero-based position in `records.ranges`.
    #[serde(deserialize_with = "deserialize_integer")]
    pub usize,
);
