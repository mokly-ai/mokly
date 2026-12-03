//! Research-only dumps of key inputs, written when `MOKLY_RESEARCH_DUMP` names a directory.

use std::sync::atomic::{AtomicU64, Ordering};

static NEXT: AtomicU64 = AtomicU64::new(0);

/// Whether research dumps are enabled.
pub fn enabled() -> bool {
    std::env::var_os("MOKLY_RESEARCH_DUMP").is_some()
}

/// Write one JSON document into the dump directory under a unique name.
pub fn write(kind: &str, value: &serde_json::Value) {
    let Some(directory) = std::env::var_os("MOKLY_RESEARCH_DUMP") else {
        return;
    };
    let sequence = NEXT.fetch_add(1, Ordering::SeqCst);
    let path = std::path::Path::new(&directory).join(format!(
        "{kind}-{}-{sequence:04}.json",
        std::process::id()
    ));
    if let Ok(bytes) = serde_json::to_vec(value) {
        let _ = std::fs::write(path, bytes);
    }
}
