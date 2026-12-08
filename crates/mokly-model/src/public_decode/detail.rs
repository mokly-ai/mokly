//! Flat detail heads, usage states and encoded record unions preserve field placement during decoding.

use serde::de::Error;
use serde::{Deserialize, Deserializer};

use crate::public_detail_file::{
    DetailFileUsage, DetailInputOwner, DetailRangeTarget, EntryDetailV5, FamilyDetailFile,
    HistoricalDetailFile,
};

use super::raw::Record;

impl<'de> Deserialize<'de> for EntryDetailV5 {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut raw = Record::read(deserializer)?;
        let revision = raw.optional("revision")?;
        let snapshot_id = raw.optional("snapshotId")?;
        match (revision, snapshot_id) {
            (Some(revision), None) => Ok(Self::Current(FamilyDetailFile {
                revision,
                file: raw.decode()?,
            })),
            (None, Some(snapshot_id)) => Ok(Self::Historical(HistoricalDetailFile {
                snapshot_id,
                file: raw.decode()?,
            })),
            _ => Err(D::Error::custom(
                "detail requires either revision or snapshotId",
            )),
        }
    }
}

impl<'de> Deserialize<'de> for DetailFileUsage {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut raw = Record::read(deserializer)?;
        let status: String = raw.required("status")?;
        if status != "ready" {
            raw.reject(&["instances", "slots", "ranges"])?;
        }
        match status.as_str() {
            "pending" => Ok(Self::Pending),
            "unavailable" => Ok(Self::Unavailable),
            "ready" => Ok(Self::Ready {
                instances: raw.required("instances")?,
                slots: raw.required("slots")?,
                ranges: raw.required("ranges")?,
            }),
            _ => Err(D::Error::unknown_variant(
                &status,
                &["pending", "unavailable", "ready"],
            )),
        }
    }
}

impl<'de> Deserialize<'de> for DetailInputOwner {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut raw = Record::read(deserializer)?;
        let kind: String = raw.required("kind")?;
        match kind.as_str() {
            "entry" => {
                raw.reject(&["instance"])?;
                Ok(Self::Entry)
            }
            "instance" => Ok(Self::Instance {
                instance: raw.required("instance")?,
            }),
            _ => Err(D::Error::unknown_variant(&kind, &["entry", "instance"])),
        }
    }
}

impl<'de> Deserialize<'de> for DetailRangeTarget {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut raw = Record::read(deserializer)?;
        let kind: String = raw.required("kind")?;
        match kind.as_str() {
            "instance" => {
                raw.reject(&["slot"])?;
                Ok(Self::Instance {
                    instance: raw.required("instance")?,
                })
            }
            "slot" => {
                raw.reject(&["instance"])?;
                Ok(Self::Slot {
                    slot: raw.required("slot")?,
                })
            }
            "root" => {
                raw.reject(&["instance", "slot"])?;
                Ok(Self::Root)
            }
            _ => Err(D::Error::unknown_variant(
                &kind,
                &["instance", "slot", "root"],
            )),
        }
    }
}
