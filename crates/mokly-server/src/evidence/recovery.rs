//! Probe recovery uses the accepted Changes projection and its failure policy.

use std::sync::Arc;
use std::time::{Duration, Instant};

use mokly_model::public_metadata::ChangesStatus;

use crate::changes::{self, Accepted, Commit};
use crate::detail_encoding::DetailEncoder;
use crate::error::{Result, ServerError};
use crate::snapshot::Snapshot;

use super::CompletionPublication;

pub(super) fn project(
    current: &Snapshot,
    usage: &Snapshot,
    encoder: &dyn DetailEncoder,
) -> Result<Option<CompletionPublication>> {
    if current.index.changes_status != ChangesStatus::Ready {
        return Ok(None);
    }
    let Some(accepted) = &current.changes else {
        return Ok(None);
    };
    if current.index.revision.checked_add(1).is_none() || accepted.cancel.cancelled() {
        return Ok(None);
    }
    let started = Instant::now();
    match changes::project_usage(
        current,
        usage,
        ChangesStatus::Ready,
        Some(accepted.clone()),
        encoder,
    ) {
        Ok(snapshot) if !accepted.cancel.cancelled() => Ok(Some(snapshot.into())),
        Err(error) if changes::reportable_failure(accepted.cancel.as_ref(), &error) => {
            let snapshot =
                changes::project_usage(current, usage, ChangesStatus::Unavailable, None, encoder)?;
            Ok(Some(CompletionPublication {
                snapshot,
                failure: Some(RecoveryFailure {
                    accepted: accepted.clone(),
                    error,
                    elapsed: started.elapsed(),
                }),
            }))
        }
        _ => Ok(None),
    }
}

pub(crate) struct RecoveryFailure {
    accepted: Arc<Accepted>,
    error: ServerError,
    elapsed: Duration,
}

impl RecoveryFailure {
    /// Report only after the usage publication took effect.
    pub(crate) fn report(self) -> Result<()> {
        if !changes::reportable_failure(self.accepted.cancel.as_ref(), &self.error) {
            return Ok(());
        }
        let Some(source) = &self.accepted.source else {
            return Err(self.error);
        };
        self.accepted.cancel.commit(&Commit(&|| {
            source.finished(Err(&self.error), self.elapsed);
            true
        }));
        Ok(())
    }
}
