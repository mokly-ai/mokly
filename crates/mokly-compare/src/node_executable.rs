//! Shared parent-side Node selection for probes and base installs.
//!
//! `selected` names the Node program that the operator chose. Rendering
//! passes that selection to the sidecar factory, which resolves it at each
//! start. Probes and base installs resolve it here, before they change the
//! folder of a child.

use std::env;
use std::path::PathBuf;

use mokly_platform::programs;

use crate::error::{Error, Result};

/// Return the value of `MOKLY_NODE_EXECUTABLE`, or else the bare name `node`.
pub fn selected() -> PathBuf {
    env::var_os("MOKLY_NODE_EXECUTABLE").map_or_else(|| PathBuf::from("node"), PathBuf::from)
}

/// Resolve the operator's Node without searching relative PATH entries.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = NodeExecutableMock))]
pub trait NodeExecutable: Send + Sync {
    /// Return a parent-resolved executable, before changing child directories.
    fn resolve(&self) -> Result<PathBuf>;
}

/// Host executable resolution of the probe and install process adapter.
pub struct SystemNodeExecutable;

impl NodeExecutable for SystemNodeExecutable {
    fn resolve(&self) -> Result<PathBuf> {
        let path = env::var_os("PATH").unwrap_or_default();
        match programs::resolve(&selected(), &path, &env::current_dir) {
            Ok(node) => Ok(node),
            Err(_) => Err(Error::CommandUnavailable),
        }
    }
}
