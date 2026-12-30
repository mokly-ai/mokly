//! Check and reserve a destination, and open its transaction.

use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

use mokly_platform::rename::Rename;

use crate::error::{Error, Result};
use crate::filesystem::Files;
use crate::location::{self, Boundary};
use crate::{ownership, reservation};

use super::{Destination, OutputTransaction, Transaction, Transactions};

/// Transaction factory with independently mockable filesystem and rename primitives.
pub struct OutputTransactions {
    /// Non-following filesystem boundary.
    pub files: Arc<dyn Files>,
    /// OS-enforced exclusive rename.
    pub rename: Arc<dyn Rename>,
}

impl OutputTransactions {
    fn validate(&self, requested: &Path, boundary: &mut Boundary) -> Result<Destination> {
        if boundary.lexical_allowed.is_none() && !requested.starts_with(&boundary.allowed) {
            let real_root = self.files.project(&boundary.allowed)?;
            for ancestor in requested.ancestors().skip(1) {
                if self.files.project(ancestor)? == real_root {
                    boundary.lexical_allowed = Some(ancestor.into());
                }
            }
        }
        let output = location::validate(self.files.as_ref(), requested, boundary)?;
        let owned = ownership::validate(self.files.as_ref(), &output)?;
        Ok(Destination {
            requested: requested.into(),
            output,
            identity: owned.map(|owned| owned.identity),
        })
    }

    fn reserve(
        &self,
        destination: Destination,
        boundary: Boundary,
    ) -> Result<Box<dyn Transaction>> {
        let Destination {
            requested,
            output,
            identity,
        } = destination;
        let root = self.files.project(&boundary.allowed)?;
        let reservation =
            reservation::acquire(self.files.as_ref(), self.rename.as_ref(), &root, &output)?;
        let transaction = OutputTransaction {
            files: self.files.clone(),
            rename: self.rename.clone(),
            requested,
            output,
            reservation,
            identity,
            boundary,
            stage_complete: Arc::new(AtomicBool::new(false)),
        };
        if let Err(error) = transaction.recheck() {
            return transaction.failure(error);
        }
        Ok(Box::new(transaction))
    }
}

impl Transactions for OutputTransactions {
    fn check(&self, output: &Path, boundary: &Boundary) -> Result<Destination> {
        let destination = self.validate(output, &mut boundary.clone())?;
        reservation::check(self.files.as_ref(), &destination.output)?;
        Ok(destination)
    }
    fn open(&self, output: &Path, mut boundary: Boundary) -> Result<Box<dyn Transaction>> {
        let destination = self.validate(output, &mut boundary)?;
        self.reserve(destination, boundary)
    }
    fn open_checked(
        &self,
        checked: Destination,
        mut boundary: Boundary,
    ) -> Result<Box<dyn Transaction>> {
        let destination = self.validate(&checked.requested, &mut boundary)?;
        if destination != checked {
            return Err(Error::Replaced {
                path: checked.output,
            });
        }
        self.reserve(destination, boundary)
    }
}
