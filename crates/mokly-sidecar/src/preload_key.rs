//! The part of a render key that holds the modules of `NODE_OPTIONS`.

use std::sync::Arc;

/// What a side knows now about the modules that its processes load first.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = PreloadStateMock))]
pub trait PreloadState: Send + Sync {
    /// The digest for the keys of the side, or `None` when no module needs one.
    fn digest(&self) -> Option<String>;
}

/// The digest that the keys of one generation hold.
#[derive(Clone)]
pub struct PreloadKey {
    digest: Option<String>,
    state: Arc<dyn PreloadState>,
}

impl PreloadKey {
    /// Keep the digest that a state has now.
    pub fn new(state: Arc<dyn PreloadState>) -> Self {
        Self {
            digest: state.digest(),
            state,
        }
    }

    /// The digest, or `None` when no module needs one.
    pub fn digest(&self) -> Option<&str> {
        self.digest.as_deref()
    }

    /// Whether each process of the side still started with the modules that the digest holds.
    pub fn holds(&self) -> bool {
        self.state.digest() == self.digest
    }
}

#[cfg(test)]
#[path = "_tests_/preload_key_tests.rs"]
mod preload_key_tests;
