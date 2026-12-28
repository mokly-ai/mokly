//! Decode the status records of Git.

use std::collections::BTreeSet;

use crate::error::{Error, Result};

/// Parse porcelain v1 -z, retaining both rename or copy paths and escaping no data yet.
pub(crate) fn status_paths(bytes: &[u8]) -> Result<Vec<String>> {
    if !bytes.is_empty() && bytes.last() != Some(&0) {
        return Err(Error::Checkout);
    }
    let mut records = bytes.split(|byte| *byte == 0).peekable();
    let mut paths = BTreeSet::new();
    while let Some(record) = records.next() {
        if record.is_empty() {
            continue;
        }
        if record.len() < 4 || record[2] != b' ' {
            return Err(Error::Checkout);
        }
        let path = String::from_utf8_lossy(&record[3..]).into_owned();
        paths.insert(path);
        if record[..2].iter().any(|byte| matches!(byte, b'R' | b'C')) {
            let Some(source) = records.next().filter(|record| !record.is_empty()) else {
                return Err(Error::Checkout);
            };
            paths.insert(String::from_utf8_lossy(source).into_owned());
        }
    }
    let mut paths: Vec<_> = paths.into_iter().collect();
    paths.sort_by(|left, right| left.encode_utf16().cmp(right.encode_utf16()));
    Ok(paths)
}
