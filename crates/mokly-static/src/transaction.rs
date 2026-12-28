//! Staging, exclusive installation, rollback, and retained recovery failures.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_platform::rename::Rename;

use crate::error::{Error, InternalError, Result};
use crate::filesystem::{Entry, Files, Identity};
use crate::location::{self, Boundary};
use crate::stage_writer::StageWriter;
use crate::{ownership, reservation};

mod factory;
pub use self::factory::OutputTransactions;

/// The production memory limit for before documents held until the embed scan finishes.
pub(crate) const BEFORE_DOCUMENT_MEMORY_LIMIT: usize = 16 * 1024 * 1024;

/// Command cancellation; the commit rename and cleanup never consult it.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = CancellationMock))]
pub trait Cancellation: Send + Sync {
    /// Drain delivered notifications before answering where the host requires it.
    fn requested(&self) -> bool;
}

/// Operation-owned transaction. The caller must settle it on every outcome.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = TransactionMock))]
pub trait Transaction: Send + Sync {
    /// Pinned physical output, independent of later symlink retargeting.
    fn output(&self) -> &Path;
    /// Exact operation-owned reservation for actionable cleanup diagnostics.
    fn recovery_path(&self) -> &Path;
    /// Validate added source protections before rendering or installation.
    fn protect(&mut self, inputs: Vec<PathBuf>) -> Result<()>;
    /// Open the private stage for exclusive writes before assembly.
    fn open_stage(&self, cancellation: Arc<dyn Cancellation>) -> Result<StageWriter>;
    /// Commit the prepared stage; all recovery is settled before returning.
    ///
    /// Installation rechecks the output location and its ownership, then checks
    /// cancellation, before it moves the old output to `backup`. It checks
    /// cancellation again after it validates that backup. The commit rename and
    /// the cleanup after it never consult cancellation.
    fn install(&self, cancellation: &dyn Cancellation) -> Result<()>;
    /// Abandon a pre-installation operation and clean its stage exactly once.
    fn abandon(&self) -> Result<()>;
}

/// A destination that passed the checks that write nothing.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Destination {
    /// Requested output path.
    pub requested: PathBuf,
    /// Physical output path at the time of the check.
    pub output: PathBuf,
    /// Identity of the output directory, or none when the output was absent.
    pub identity: Option<Identity>,
}

/// Output admission boundary.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = TransactionsMock))]
pub trait Transactions: Send + Sync {
    /// Validate a destination and its ownership, and refuse a reserved one, without a
    /// write. Consumer code that names more roots can run after this check.
    fn check(&self, output: &Path, boundary: &Boundary) -> Result<Destination>;
    /// Validate ownership and reserve a safe destination.
    fn open(&self, output: &Path, boundary: Boundary) -> Result<Box<dyn Transaction>>;
    /// Open a checked destination with its complete boundary. A destination that
    /// changed since its check is refused before the first write.
    fn open_checked(
        &self,
        destination: Destination,
        boundary: Boundary,
    ) -> Result<Box<dyn Transaction>>;
}

struct OutputTransaction {
    files: Arc<dyn Files>,
    rename: Arc<dyn Rename>,
    requested: PathBuf,
    output: PathBuf,
    reservation: PathBuf,
    identity: Option<Identity>,
    boundary: Boundary,
    stage_complete: Arc<AtomicBool>,
}

impl OutputTransaction {
    fn recheck(&self) -> Result<()> {
        let output = location::validate(self.files.as_ref(), &self.requested, &self.boundary)?;
        if output != self.output {
            return Err(Error::Replaced {
                path: self.output.clone(),
            });
        }
        let identity =
            ownership::validate(self.files.as_ref(), &self.output)?.map(|owned| owned.identity);
        if identity != self.identity {
            return Err(Error::Replaced {
                path: self.output.clone(),
            });
        }
        Ok(())
    }
    fn move_exclusive(&self, source: &Path, destination: &Path) -> Result<()> {
        match self.rename.exclusive(source, destination) {
            Ok(()) => Ok(()),
            Err(source) => Err(InternalError::Rename { source }.into()),
        }
    }
    fn failure<T>(&self, primary: Error) -> Result<T> {
        match self.abandon() {
            Ok(()) => Err(primary),
            Err(cleanup) => Err(Error::Recovery {
                primary: Box::new(primary),
                cleanup: Box::new(cleanup),
                path: self.reservation.clone(),
            }),
        }
    }
    #[tracing::instrument(name = "output.rollback", skip_all, err)]
    fn restore(&self, primary: Error) -> Result<()> {
        let backup = self.reservation.join("backup");
        let result = (|| {
            if !matches!(self.files.entry(&backup)?, Some(Entry::Directory(_)))
                || self.files.entry(&self.output)?.is_some()
            {
                return Err(Error::Unexpected {
                    path: backup.clone(),
                });
            }
            self.move_exclusive(&backup, &self.output)
        })();
        match result {
            Ok(()) => self.failure(primary),
            Err(cleanup) => Err(Error::Recovery {
                primary: Box::new(primary),
                cleanup: Box::new(cleanup),
                path: backup,
            }),
        }
    }
}

impl Transaction for OutputTransaction {
    fn output(&self) -> &Path {
        &self.output
    }
    fn recovery_path(&self) -> &Path {
        &self.reservation
    }
    fn protect(&mut self, inputs: Vec<PathBuf>) -> Result<()> {
        self.boundary.inputs.extend(inputs);
        self.recheck()
    }
    fn open_stage(&self, cancellation: Arc<dyn Cancellation>) -> Result<StageWriter> {
        StageWriter::open(
            self.output.clone(),
            self.reservation.join("stage"),
            self.files.clone(),
            self.rename.clone(),
            cancellation,
            self.stage_complete.clone(),
            BEFORE_DOCUMENT_MEMORY_LIMIT,
        )
    }
    #[tracing::instrument(name = "output.install", skip_all, err)]
    fn install(&self, cancellation: &dyn Cancellation) -> Result<()> {
        if let Err(error) = self.recheck() {
            return self.failure(error);
        }
        if cancellation.requested() {
            return self.failure(Error::Cancelled);
        }
        let stage = self.reservation.join("stage");
        if !self.stage_complete.load(Ordering::Acquire) {
            return self.failure(Error::Unexpected { path: stage });
        }
        let backup = self.reservation.join("backup");
        if self.identity.is_some() {
            let capture = tracing::info_span!("output.capture");
            if let Err(error) = capture.in_scope(|| self.move_exclusive(&self.output, &backup)) {
                return self.failure(error);
            }
            let captured = ownership::validate(self.files.as_ref(), &backup);
            match captured {
                Ok(Some(owned)) if Some(&owned.identity) == self.identity.as_ref() => {}
                Ok(_) => {
                    return self.restore(Error::Replaced {
                        path: backup.clone(),
                    });
                }
                Err(error) => return self.restore(error),
            }
            if cancellation.requested() {
                return self.restore(Error::Cancelled);
            }
        }
        if let Err(error) = self.move_exclusive(&stage, &self.output) {
            return if self.identity.is_some() {
                self.restore(error)
            } else {
                self.failure(error)
            };
        }
        let cleanup = (|| {
            if self.identity.is_some() {
                let owned =
                    ownership::validate(self.files.as_ref(), &backup)?.ok_or_else(|| {
                        Error::Replaced {
                            path: backup.clone(),
                        }
                    })?;
                if Some(&owned.identity) != self.identity.as_ref() {
                    return Err(Error::Replaced {
                        path: backup.clone(),
                    });
                }
                ownership::dispose(self.files.as_ref(), &backup, owned)?;
            }
            self.abandon()
        })();
        match cleanup {
            Ok(()) => Ok(()),
            Err(source) => Err(Error::Installed {
                source: Box::new(source),
                path: self.reservation.clone(),
            }),
        }
    }
    #[tracing::instrument(name = "output.cleanup", skip_all, err)]
    fn abandon(&self) -> Result<()> {
        reservation::cleanup(self.files.as_ref(), &self.reservation)
    }
}

impl std::fmt::Debug for dyn Cancellation + '_ {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("Cancellation")
    }
}

impl std::fmt::Debug for dyn Transaction + '_ {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("Transaction")
    }
}
