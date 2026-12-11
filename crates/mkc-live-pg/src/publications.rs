//! Order pending ticks, retained departures and the final publication.

use std::collections::BTreeMap;
use std::sync::{Mutex, PoisonError};

use mkc_domain::ids::ProjectId;
use mkc_live_interface::error::{Error, Result};
use mkc_live_interface::relay::{ProjectBatch, ReplicaId, TickBatch};
use tokio::sync::{Notify, mpsc, oneshot};

use crate::pending_gaps::{PendingGaps, tick_projects};
use crate::relay::Failure;

#[derive(Default)]
pub(super) struct PendingPublications {
    pending: Mutex<Pending>,
    ready: Notify,
}

#[derive(Default)]
struct Pending {
    departures: BTreeMap<ReplicaId, BTreeMap<ProjectId, ProjectBatch>>,
    final_publication: Option<FinalPublication>,
    closed: bool,
}

pub(super) enum Publication {
    Tick(TickBatch),
    Final(FinalPublication),
}

pub(super) struct FinalPublication {
    pub(super) departures: TickBatch,
    pub(super) completed: oneshot::Sender<Result<()>>,
}

impl PendingPublications {
    pub(super) fn publish(
        &self,
        outbound: &mpsc::Sender<TickBatch>,
        gaps: &PendingGaps,
        batch: TickBatch,
    ) -> Result<()> {
        let mut pending = self.pending.lock().unwrap_or_else(PoisonError::into_inner);
        if pending.closed || outbound.is_closed() {
            return Err(Error::internal(Failure::SenderStopped));
        }
        let mut batch = if pending.departures.is_empty() {
            match outbound.try_send(batch) {
                Ok(()) => return Ok(()),
                Err(mpsc::error::TrySendError::Full(batch)) => batch,
                Err(mpsc::error::TrySendError::Closed(_)) => {
                    return Err(Error::internal(Failure::SenderStopped));
                }
            }
        } else {
            batch
        };
        for (&project, updates) in &mut batch.projects {
            if !updates.left.is_empty() {
                pending
                    .departures
                    .entry(batch.replica)
                    .or_default()
                    .entry(project)
                    .or_default()
                    .left
                    .append(&mut updates.left);
            }
        }
        let mut dropped = tick_projects(&batch).peekable();
        if dropped.peek().is_some() {
            gaps.extend(dropped);
            return Err(Error::internal(Failure::QueueFull));
        }
        Ok(())
    }

    pub(super) fn close(&self, departures: TickBatch) -> Result<oneshot::Receiver<Result<()>>> {
        let mut pending = self.pending.lock().unwrap_or_else(PoisonError::into_inner);
        if pending.closed {
            return Err(Error::internal(Failure::SenderStopped));
        }
        let (completed, completion) = oneshot::channel();
        pending.closed = true;
        pending.final_publication = Some(FinalPublication {
            departures,
            completed,
        });
        self.ready.notify_one();
        Ok(completion)
    }

    /// Take older ticks before retained departures and the final publication.
    ///
    /// Check the send queue under the admission lock so new ticks cannot overtake departures.
    pub(super) async fn recv(
        &self,
        batches: &mut mpsc::Receiver<TickBatch>,
    ) -> Option<Publication> {
        loop {
            {
                let mut pending = self.pending.lock().unwrap_or_else(PoisonError::into_inner);
                if let Ok(batch) = batches.try_recv() {
                    return Some(Publication::Tick(batch));
                }
                if let Some((replica, projects)) = pending.departures.pop_first() {
                    return Some(Publication::Tick(TickBatch { replica, projects }));
                }
                if let Some(publication) = pending.final_publication.take() {
                    return Some(Publication::Final(publication));
                }
            }
            tokio::select! {
                biased;
                batch = batches.recv() => return batch.map(Publication::Tick),
                () = self.ready.notified() => {}
            }
        }
    }
}
