//! Route live messages and collect updates for the replica relay.

use std::collections::{BTreeMap, HashMap};
use std::mem;
use std::num::NonZeroUsize;
use std::sync::Arc;

use mkc_domain::ids::ProjectId;
use mkc_live_interface::error::{Error, Result};
use mkc_live_interface::messages::{PeerEvent, ServerMessage, ServerSignal};
use mkc_live_interface::presence::Participant;
use mkc_live_interface::relay::{InboundEvent, ProjectBatch, RelayMessage, ReplicaId, TickBatch};
use tokio::sync::Notify;
use tokio::time::Instant;
use uuid::Uuid;

use crate::outbound::OutboundQueue;
use crate::project::{PRESENCE_EXPIRY, Project};
use crate::tick::{PendingEvent, PendingEvents};

#[derive(Default)]
pub(super) struct State {
    projects: HashMap<ProjectId, Project>,
    pending: PendingEvents,
    changes: BTreeMap<ProjectId, ProjectBatch>,
    departures: Arc<Notify>,
    expiry: Option<Instant>,
    stopped: bool,
}

impl State {
    pub(super) fn register(
        &mut self,
        project: ProjectId,
        participant: Participant,
        capacity: NonZeroUsize,
    ) -> Result<Arc<OutboundQueue>> {
        if self.stopped {
            return Err(Error::HubStopped);
        }
        let active = self.projects.entry(project).or_default();
        let changes = self.changes.entry(project).or_default();
        changes.sync |= active.is_empty();
        changes.present.push(participant.clone());
        Ok(active.register(participant, capacity))
    }

    pub(super) fn remove(&mut self, project: ProjectId, id: Uuid) {
        if let Some(active) = self.projects.get_mut(&project) {
            active.leave(None, id);
            let changes = self.changes.entry(project).or_default();
            changes
                .present
                .retain(|participant| participant.connection != id);
            changes.left.push(id);
            if active.is_empty() {
                self.projects.remove(&project);
                changes.sync = false;
            }
            self.departures.notify_one();
        }
    }

    pub(super) fn departure_signal(&self) -> Arc<Notify> {
        Arc::clone(&self.departures)
    }

    pub(super) fn take_departures(&mut self, replica: ReplicaId) -> TickBatch {
        let mut projects = BTreeMap::new();
        self.changes.retain(|&project, updates| {
            if !updates.left.is_empty() {
                projects.insert(
                    project,
                    ProjectBatch {
                        left: mem::take(&mut updates.left),
                        ..ProjectBatch::default()
                    },
                );
            }
            !updates.is_empty()
        });
        TickBatch { replica, projects }
    }

    pub(super) fn snapshot(&self, project: ProjectId, except: Uuid) -> Option<Arc<ServerMessage>> {
        self.projects
            .get(&project)
            .map(|active| active.snapshot(except))
    }

    pub(super) fn queue(&mut self, pending: PendingEvent, key: Option<&'static str>) -> Result<()> {
        if self.stopped {
            return Err(Error::HubStopped);
        }
        if let PeerEvent::Presence(update) = &pending.event
            && let Some(active) = self.projects.get_mut(&pending.project)
        {
            active.update(None, update);
        }
        self.pending.push(pending, key);
        Ok(())
    }

    pub(super) fn finish_tick(&mut self, replica: ReplicaId, heartbeat: bool) -> Option<TickBatch> {
        if self.stopped {
            return None;
        }
        let mut projects = mem::take(&mut self.changes);
        if heartbeat {
            for (&project, active) in &self.projects {
                projects.entry(project).or_default().present = active.local_participants();
            }
        } else {
            for (&project, updates) in &mut projects {
                if let Some(active) = self.projects.get(&project) {
                    active.refresh_introductions(&mut updates.present);
                }
            }
        }
        for pending in self.pending.drain() {
            let active = self.projects.get(&pending.project);
            if matches!(pending.event, PeerEvent::Presence(_))
                && !active.is_some_and(|project| project.has_socket(pending.connection))
            {
                continue;
            }
            if let Some(active) = active {
                active.send(
                    Some(pending.connection),
                    ServerMessage::ClientEvent(pending.event.clone()),
                );
            }
            projects
                .entry(pending.project)
                .or_default()
                .events
                .push(pending.event);
        }
        Some(TickBatch { replica, projects })
    }

    pub(super) fn deliver(&mut self, replica: ReplicaId, event: InboundEvent) -> Option<TickBatch> {
        match event {
            InboundEvent::Notice(notice) => {
                if let Some(active) = self.projects.get(&notice.project) {
                    active.send(
                        None,
                        ServerMessage::Signal(ServerSignal::Notice(notice.notice)),
                    );
                }
                None
            }
            InboundEvent::Relay(message) if message.replica != replica => {
                self.deliver_relay(replica, message)
            }
            InboundEvent::Relay(_) => None,
            InboundEvent::Gap => {
                for (&project, active) in &self.projects {
                    active.resync();
                    self.changes.entry(project).or_default().sync = true;
                }
                None
            }
        }
    }

    fn deliver_relay(&mut self, replica: ReplicaId, message: RelayMessage) -> Option<TickBatch> {
        let active = self.projects.get_mut(&message.project)?;
        if message.gap {
            active.resync();
            self.changes.entry(message.project).or_default().sync = true;
        }
        let now = Instant::now();
        if !message.updates.present.is_empty() {
            self.expiry.get_or_insert(now + PRESENCE_EXPIRY);
        }
        for participant in message.updates.present {
            active.heartbeat(message.replica, participant, now);
        }
        for event in message.updates.events {
            active.relay_event(message.replica, event);
        }
        for connection in message.updates.left {
            active.leave(Some(message.replica), connection);
        }
        if !message.updates.sync {
            return None;
        }
        let updates = ProjectBatch {
            present: active.local_participants(),
            ..ProjectBatch::default()
        };
        Some(TickBatch {
            replica,
            projects: BTreeMap::from([(message.project, updates)]),
        })
    }

    pub(super) fn next_expiry(&self) -> Option<Instant> {
        self.expiry
    }

    pub(super) fn expire(&mut self) {
        let now = Instant::now();
        self.expiry = self
            .projects
            .values_mut()
            .filter_map(|active| active.expire(now))
            .min();
    }

    pub(super) fn shutdown(&mut self, replica: ReplicaId) -> Option<TickBatch> {
        if mem::replace(&mut self.stopped, true) {
            return None;
        }
        self.pending = PendingEvents::default();
        let mut projects = mem::take(&mut self.changes);
        for updates in projects.values_mut() {
            updates.present.clear();
            updates.sync = false;
        }
        for (project, active) in self.projects.drain() {
            projects
                .entry(project)
                .or_default()
                .left
                .extend(active.close());
        }
        Some(TickBatch { replica, projects })
    }
}
