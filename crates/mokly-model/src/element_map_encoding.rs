//! Canonical element map encoding with a byte limit.

use std::io::{self, Write};
use std::iter;
use std::sync::Arc;

use serde::ser::SerializeStruct;
use serde::{Serialize, Serializer};

use crate::element_map::ElementMapV1;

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
