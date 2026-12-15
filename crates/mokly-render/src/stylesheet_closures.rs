//! Cold closure compilations retained for serial class-map preparation.

use std::collections::BTreeMap;

use crate::stylesheet_compiler::Compilation;
use crate::stylesheet_weight;

/// The attempt's closure compilations and their running byte charge.
pub(super) struct ClosureCompilations {
    compilations: BTreeMap<String, KeptCompilation>,
    retained: usize,
    limit: usize,
}

struct KeptCompilation {
    compilation: Compilation,
    bytes: usize,
}

impl ClosureCompilations {
    /// Start an empty collection with the byte limit of the attempt's stylesheet store.
    pub(super) fn new(limit: usize) -> Self {
        Self {
            compilations: BTreeMap::new(),
            retained: 0,
            limit,
        }
    }

    /// Keep the latest compilation for the key if it fits beside the other keys.
    pub(super) fn keep(&mut self, key: String, compilation: Compilation) {
        self.take(&key);
        let bytes = stylesheet_weight::bundle(&compilation.bundle)
            + compilation.capture.stamp.retained_bytes()
            + compilation.capture.evidence.retained_bytes();
        if bytes <= self.limit - self.retained {
            self.retained += bytes;
            self.compilations
                .insert(key, KeptCompilation { compilation, bytes });
        }
    }

    /// Remove the compilation and release its byte charge.
    pub(super) fn take(&mut self, key: &str) -> Option<Compilation> {
        let kept = self.compilations.remove(key)?;
        self.retained -= kept.bytes;
        Some(kept.compilation)
    }

    /// The number of compilations still kept by the attempt.
    #[cfg(test)]
    pub(super) fn len(&self) -> usize {
        self.compilations.len()
    }

    /// The current byte charge of the kept compilations.
    #[cfg(test)]
    pub(super) fn retained_bytes(&self) -> usize {
        self.retained
    }
}
