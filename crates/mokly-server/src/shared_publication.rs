//! Usage and Changes updates share the rebuild publication fence.

use std::borrow::Cow;
use std::cell::Cell;
use std::sync::Arc;

use mokly_model::public_metadata::ChangesStatus;

use crate::changes::{self, Accepted, ChangeCancellation, ChangeCommit, Commit};
use crate::changes_install::ChangeInstallation;
use crate::error::Result;
use crate::evidence;
use crate::probe_completion::ProbeWake;
use crate::publication::{Delivery, Publications, SharedPublication, Subscription, event};
use crate::snapshot::Snapshot;

impl Publications for SharedPublication {
    fn with_changes(&self, accepted: &Arc<Accepted>, commit: &dyn ChangeCommit) -> bool {
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        !state.closed
            && state
                .delivery
                .snapshot
                .changes
                .as_ref()
                .is_some_and(|current| Arc::ptr_eq(current, accepted))
            && commit.apply()
    }

    fn completed_many(&self, origin: &Snapshot, routes: &[String]) -> Result<()> {
        let _build = self.build.lock().unwrap_or_else(|error| error.into_inner());
        self.publish_usage(origin, routes)
    }

    fn completed_probes(&self) -> Result<()> {
        let _build = self.build.lock().unwrap_or_else(|error| error.into_inner());
        let origin = self.current();
        let Some(completions) = origin.documents.probe_completions() else {
            return Ok(());
        };
        let routes: Vec<_> = completions
            .take()
            .into_iter()
            .filter(|route| origin.completed.contains_key(route))
            .collect();
        self.publish_usage(&origin, &routes)
    }

    fn changes(
        &self,
        origin: &Snapshot,
        status: ChangesStatus,
        accepted: Option<Arc<Accepted>>,
        cancel: &dyn ChangeCancellation,
        installation: Option<&dyn ChangeInstallation>,
    ) -> Result<bool> {
        let _build = self.build.lock().unwrap_or_else(|error| error.into_inner());
        loop {
            let current = {
                let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
                if state.closed
                    || cancel.cancelled()
                    || !Arc::ptr_eq(&state.delivery.snapshot.documents, &origin.documents)
                {
                    return Ok(false);
                }
                state.delivery.snapshot.clone()
            };
            if current.index.changes_status == status && accepted.is_none() {
                return Ok(true);
            }
            let next = changes::project(&current, status, accepted.clone(), self.encoder.as_ref())?;
            if cancel.cancelled() {
                return Ok(false);
            }
            if let Some(installation) = installation {
                installation.install()?;
            }
            let replaced = Cell::new(false);
            let installed = cancel.commit(&Commit(&|| {
                let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
                if state.closed {
                    return false;
                }
                if !Arc::ptr_eq(&state.delivery.snapshot, &current) {
                    replaced.set(true);
                    return false;
                }
                state.publish(next.clone());
                true
            }));
            if installed || cancel.cancelled() || !replaced.get() {
                return Ok(installed);
            }
        }
    }
    fn close(&self) {
        {
            let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
            state.closed = true;
            state.delivery.snapshot.lease.expire();
        }
        let _build = self.build.lock().unwrap_or_else(|error| error.into_inner());
    }
    fn current(&self) -> Arc<Snapshot> {
        self.state
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .delivery
            .snapshot
            .clone()
    }
    fn delivery(&self) -> Delivery {
        self.state
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .delivery
            .clone()
    }
    fn subscribe(&self) -> Subscription {
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        Subscription {
            current: event(&state.delivery.snapshot),
            updates: state.updates.subscribe(),
        }
    }

    fn probe_wake(&self) -> Option<Arc<ProbeWake>> {
        Some(self.probe_wake.clone())
    }
}

impl SharedPublication {
    /// Project a completion batch while holding the publication build lock.
    fn publish_usage(&self, origin: &Snapshot, routes: &[String]) -> Result<()> {
        loop {
            let current = {
                let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
                if state.closed
                    || !Arc::ptr_eq(&state.delivery.snapshot.documents, &origin.documents)
                {
                    return Ok(());
                }
                state.delivery.snapshot.clone()
            };
            let updates = routes.iter().filter_map(|route| {
                if !origin.views.contains_key(route) {
                    return None;
                }
                let value = match current.documents.probe_usage(route) {
                    Some(usage) => evidence::UsageValue::Probe(usage),
                    None if current.completed.contains_key(route) => return None,
                    None => {
                        evidence::UsageValue::First(Cow::Owned(current.documents.usage(route)?))
                    }
                };
                Some(evidence::UsageUpdate { route, value })
            });
            let Some(evidence::CompletionPublication {
                snapshot: next,
                failure,
            }) = evidence::project(&current, updates, self.encoder.as_ref())?
            else {
                return Ok(());
            };
            let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
            if state.closed {
                return Ok(());
            }
            if !Arc::ptr_eq(&state.delivery.snapshot, &current) {
                continue;
            }
            if next.index.revision == current.index.revision {
                state.delivery.snapshot = next;
            } else {
                state.publish(next);
            }
            drop(state);
            return failure.map_or(Ok(()), |failure| failure.report());
        }
    }
}
