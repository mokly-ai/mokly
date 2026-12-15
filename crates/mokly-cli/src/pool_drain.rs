//! Sidecar lifecycle of one static build: release idle sidecars, then stop the pool once.

use std::sync::{Arc, Mutex};

use mokly_cli::build::BuildError;
use mokly_cli::static_build::Drain;
use mokly_sidecar::pool::{Pool, SidecarPool};

/// Drains the command's sidecar pool for the static build pipeline.
pub(crate) struct PoolDrain {
    pool: Arc<Pool>,
    stopped: Mutex<bool>,
}

impl PoolDrain {
    /// Wrap the command's pool. The first stop shuts it down, and later stops do nothing.
    pub(crate) fn new(pool: Arc<Pool>) -> Self {
        Self {
            pool,
            stopped: Mutex::new(false),
        }
    }
}

impl Drain for PoolDrain {
    fn release_idle(&self) {
        if let Err(error) = self.pool.release_idle() {
            tracing::warn!(%error, "could not release idle sidecars");
        }
    }

    fn stop(&self) -> Result<(), BuildError> {
        let mut stopped = self
            .stopped
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if *stopped {
            return Ok(());
        }
        *stopped = true;
        match self.pool.shutdown() {
            Ok(()) => Ok(()),
            Err(source) => Err(BuildError::Rendering {
                source: Box::new(mokly_graph::error::GraphError::Internal(
                    mokly_graph::error::InternalError::Provider {
                        source: Box::new(source),
                    },
                )),
                warnings: Vec::new(),
            }),
        }
    }
}
