//! Rendering services of one build, started by the first step that needs them.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_cli::build::BuildError;
use mokly_cli::grammar::Common;
use mokly_cli::pre_installation;
use mokly_cli::static_admission::StorybookRoots;
use mokly_cli::static_build::Drain;
use mokly_source_interface::tree::SourceTree;

use crate::one_shot_runtime::{OneShotOutput, one_shot_services};
use crate::pool_drain::PoolDrain;
use crate::render_runtime::Services;
use crate::static_runtime::Context;
#[cfg(debug_assertions)]
use crate::test_faults;

/// The services of a running build and the one owner of their shutdown.
#[derive(Clone)]
pub(super) struct Running {
    pub(super) services: Services,
    pub(super) drain: Arc<dyn Drain>,
}

/// Storybook roots need a sidecar before the output reservation. Every other build
/// starts its services after the reservation.
pub(super) struct BuildServices {
    cwd: PathBuf,
    common: Common,
    pub(super) context: Context,
    tree: Arc<dyn SourceTree>,
    running: Mutex<Option<Running>>,
}

impl BuildServices {
    pub(super) fn new(
        cwd: &Path,
        common: &Common,
        context: &Context,
        tree: Arc<dyn SourceTree>,
    ) -> Self {
        Self {
            cwd: cwd.to_owned(),
            common: common.clone(),
            context: context.clone(),
            tree,
            running: Mutex::new(None),
        }
    }

    /// Return the services of this build, and create them at the first call.
    pub(super) fn start(&self, repository: &Path) -> Result<Running, BuildError> {
        let mut running = self
            .running
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if let Some(running) = running.as_ref() {
            return Ok(running.clone());
        }
        let services = match one_shot_services(
            self.tree.clone(),
            &self.cwd,
            repository,
            &self.common,
            self.context.cancellation.clone(),
            self.context.cache.clone(),
            OneShotOutput {
                phases: self.context.phases.clone(),
                style: self.context.style.clone(),
                redactor: self.context.redactor.clone(),
            },
        ) {
            Ok(services) => services,
            Err(source) => {
                return Err(BuildError::Rendering {
                    source: Box::new(source),
                    warnings: Vec::new(),
                });
            }
        };
        #[cfg(debug_assertions)]
        test_faults::pool_gate();
        *self
            .context
            .pool
            .lock()
            .unwrap_or_else(|error| error.into_inner()) = Some(services.pool.clone());
        let started = Running {
            drain: Arc::new(PoolDrain::new(services.pool.clone())),
            services,
        };
        *running = Some(started.clone());
        Ok(started)
    }

    /// Stop the services after a failure, and keep both failures.
    pub(super) fn stop(&self, primary: BuildError) -> BuildError {
        let running = self
            .running
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        match running.as_ref().map(|running| running.drain.stop()) {
            None | Some(Ok(())) => primary,
            Some(Err(shutdown)) => BuildError::Shutdown {
                primary: Box::new(primary),
                shutdown: Box::new(shutdown),
            },
        }
    }
}

impl StorybookRoots for BuildServices {
    fn expand(&self, mut config: ResolvedConfig) -> Result<ResolvedConfig, BuildError> {
        let running = self.start(&config.repo_root)?;
        // A signal from before the registration of the pool found no pool to stop.
        pre_installation::settle(Ok(()), self.context.cancellation.as_ref())?;
        match running.services.runtime.expand_storybook_roots(&mut config) {
            Ok(()) => Ok(config),
            Err(source) => Err(BuildError::Catalogue { source }),
        }
    }
}
