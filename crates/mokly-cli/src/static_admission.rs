//! Configuration, Storybook roots, and output reservation precede Git and rendering.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_catalogue::config::ConfigLoader;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_model::output::upload_fields::ConfigPath;
use mokly_static::error::Error;
use mokly_static::location::{self, Boundary};
use mokly_static::transaction::{Transaction, Transactions};

use crate::build::BuildError;
use crate::cancellation::Cancellation;
use crate::grammar::Build;
use crate::pre_installation;

/// Validated configuration and its operation-owned reservation.
pub struct Admitted {
    /// Loaded once, with every root from `main.*`, before reservation.
    pub config: ResolvedConfig,
    /// Configuration path from the Git root, checked for a publication only.
    pub config_path: Option<ConfigPath>,
    /// Every later failure settles this transaction.
    pub transaction: Box<dyn Transaction>,
}

/// One output admission boundary consumed through dyn at command composition.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = AdmissionMock))]
pub trait Admission: Send + Sync {
    /// Load, resolve every root, and reserve before returning control to Git or rendering.
    /// The output is checked without a write before a `main.*` runs, and again after it.
    /// A publication gives its Git root, and its configuration path is checked before the
    /// reservation.
    fn open(
        &self,
        cwd: &Path,
        options: &Build,
        publication: Option<&Path>,
    ) -> Result<Admitted, BuildError>;
}

/// Runs the consumer code that names source roots.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = StorybookRootsMock))]
pub trait StorybookRoots: Send + Sync {
    /// Read each `main.*` that discovery needs, and add its roots to the configuration.
    fn expand(&self, config: ResolvedConfig) -> Result<ResolvedConfig, BuildError>;
}

/// Host-independent admission coordinator with narrow injected boundaries.
pub struct OutputAdmission {
    /// Configuration loader, using the command's captured source view.
    pub config: Arc<dyn ConfigLoader>,
    /// Roots that only a Storybook main file names.
    pub storybook: Arc<dyn StorybookRoots>,
    /// Destination ownership and writer serialization.
    pub transactions: Arc<dyn Transactions>,
    /// Delivered signal notifications.
    pub cancellation: Arc<dyn Cancellation>,
    /// Installed package and binary directories, captured by the composition root.
    pub runtime_roots: Vec<PathBuf>,
}
impl Admission for OutputAdmission {
    fn open(
        &self,
        cwd: &Path,
        options: &Build,
        publication: Option<&Path>,
    ) -> Result<Admitted, BuildError> {
        let loaded = match self.config.load(cwd, options.common.config.as_deref()) {
            Ok(config) => Ok(config),
            Err(source) => Err(BuildError::Catalogue { source }),
        };
        let mut config = pre_installation::settle(loaded, self.cancellation.as_ref())?;
        let config_path = match publication {
            Some(git_root) => match ConfigPath::new(&config.file, git_root) {
                Ok(path) => Some(path),
                Err(source) => {
                    return Err(BuildError::Static {
                        source: Error::UploadField { source },
                    });
                }
            },
            None => None,
        };
        let directory = location::output(&config, options.out.as_deref());
        let allowed = if publication.is_some() {
            directory.parent().unwrap_or(&config.repo_root)
        } else {
            &config.repo_root
        };
        let mut boundary = Boundary::catalogue(&config, allowed.into());
        boundary.roots.extend(self.runtime_roots.clone());
        let checked = if config.needs_storybook() {
            let checked = match self.transactions.check(&directory, &boundary) {
                Ok(destination) => Ok(destination),
                Err(source) => Err(BuildError::Static { source }),
            };
            let destination = pre_installation::settle(checked, self.cancellation.as_ref())?;
            config = pre_installation::settle(
                self.storybook.expand(config),
                self.cancellation.as_ref(),
            )?;
            boundary.protect_storybook(&config);
            Some(destination)
        } else {
            None
        };
        let _protection = self
            .cancellation
            .protect_output()
            .ok_or(BuildError::Cancelled)?;
        let opened = match checked {
            Some(destination) => self.transactions.open_checked(destination, boundary),
            None => self.transactions.open(&directory, boundary),
        };
        let transaction = match opened {
            Ok(transaction) => transaction,
            Err(source) => return Err(BuildError::Static { source }),
        };
        Ok(Admitted {
            config,
            config_path,
            transaction,
        })
    }
}

#[cfg(test)]
#[path = "_tests_/static_admission_tests.rs"]
mod static_admission_tests;
