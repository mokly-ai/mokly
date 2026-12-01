//! Flat detail heads and usage states preserve field placement during decoding.

use serde::de::Error;
use serde::{Deserialize, Deserializer};

use crate::public_detail_file::{
    DetailFileUsage, EntryDetailV5, FamilyDetailFile, HistoricalDetailFile,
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
