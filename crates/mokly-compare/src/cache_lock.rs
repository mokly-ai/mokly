//! One stable lock mapping for every operation of each cache kind.

use std::path::{Path, PathBuf};

use crate::cache_types::Kind;

/// Entry locks for bundles and renders use the fixed first-byte stripe mapping.
/// Use a new namespace directory if an incompatible lock layout changes this mapping.
pub(crate) fn entry_lock_path(namespace: &Path, kind: Kind, key: &str) -> PathBuf {
    let name = match kind {
        Kind::Sources | Kind::Dependencies => format!("{key}.lock"),
        Kind::Bundles | Kind::Renders => format!("stripe-{}.lock", stripe(key)),
    };
    namespace.join("locks").join(name)
}

/// The first hex byte selects one of 256 stripes. Keep it stable across releases.
pub(crate) fn stripe(key: &str) -> String {
    key.get(..2).unwrap_or("00").to_ascii_lowercase()
}
