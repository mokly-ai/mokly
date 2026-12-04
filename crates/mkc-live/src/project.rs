//! The sockets and ordered participant list for an active project.

use std::collections::HashMap;
use std::num::NonZeroUsize;
use std::sync::Arc;
use std::time::Duration;

use mkc_live_interface::messages::{PeerEvent, PresenceSignal, ServerMessage, ServerSignal};
use mkc_live_interface::presence::{Participant, PresenceUpdate};
use mkc_live_interface::relay::ReplicaId;
use tokio::time::Instant;
use uuid::Uuid;

use crate::outbound::OutboundQueue;

pub(super) const PRESENCE_EXPIRY: Duration = Duration::from_secs(30);

type ProjectSockets = HashMap<Uuid, Arc<OutboundQueue>>;

struct Entry {
    participant: Participant,
    remote: Option<Remote>,
}

#[derive(Clone, Copy)]
struct Remote {
    replica: ReplicaId,
    expires: Instant,
}

#[derive(Default)]
pub(super) struct Project {
    sockets: ProjectSockets,
    entries: HashMap<Uuid, Entry>,
    arrivals: Vec<Uuid>,
}

impl Project {
    pub(super) fn register(
        &mut self,
        participant: Participant,
        capacity: NonZeroUsize,
    ) -> Arc<OutboundQueue> {
        let id = participant.connection;
        let outbound = Arc::new(OutboundQueue::new(capacity));
        self.arrivals.push(id);
        self.entries.insert(
            id,
            Entry {
                participant: participant.clone(),
                remote: None,
            },
        );
        outbound.send(self.snapshot(id));
        self.send(
            Some(id),
            ServerMessage::Presence(PresenceSignal::Join {
                participant: Box::new(participant),
            }),
        );
        self.sockets.insert(id, Arc::clone(&outbound));
        outbound
    }

    pub(super) fn is_empty(&self) -> bool {
        self.sockets.is_empty()
    }

    pub(super) fn has_socket(&self, id: Uuid) -> bool {
        self.sockets.contains_key(&id)
    }

    pub(super) fn snapshot(&self, except: Uuid) -> Arc<ServerMessage> {
        let participants = self
            .arrivals
            .iter()
            .filter(|&&id| id != except)
            .filter_map(|id| self.entries.get(id))
            .map(|entry| entry.participant.clone())
            .collect();
        Arc::new(ServerMessage::Presence(PresenceSignal::Presence {
            participants,
        }))
    }

    pub(super) fn local_participants(&self) -> Vec<Participant> {
        self.arrivals
            .iter()
            .filter_map(|id| self.entries.get(id))
            .filter(|entry| entry.remote.is_none())
            .map(|entry| entry.participant.clone())
            .collect()
    }

    pub(super) fn refresh_introductions(&self, introductions: &mut [Participant]) {
        for participant in introductions {
            if let Some(entry) = self.entries.get(&participant.connection) {
                participant.clone_from(&entry.participant);
            }
        }
    }

    pub(super) fn resync(&self) {
        let resync = Arc::new(ServerMessage::Signal(ServerSignal::Resync));
        for (&id, socket) in &self.sockets {
            socket.send_resync(Arc::clone(&resync), || self.snapshot(id));
        }
    }

    pub(super) fn heartbeat(&mut self, replica: ReplicaId, participant: Participant, now: Instant) {
        let id = participant.connection;
        let remote = Some(Remote {
            replica,
            expires: now + PRESENCE_EXPIRY,
        });
        if let Some(entry) = self.entries.get_mut(&id) {
            if entry.remote.map(|owner| owner.replica) != Some(replica) {
                return;
            }
            entry.remote = remote;
            if entry.participant == participant {
                return;
            }
            entry.participant = participant.clone();
        } else {
            self.arrivals.push(id);
            self.entries.insert(
                id,
                Entry {
                    participant: participant.clone(),
                    remote,
                },
            );
        }
        self.send(
            None,
            ServerMessage::Presence(PresenceSignal::Join {
                participant: Box::new(participant),
            }),
        );
    }

    pub(super) fn update(&mut self, replica: Option<ReplicaId>, update: &PresenceUpdate) -> bool {
        let Some(entry) = self.entries.get_mut(&update.connection) else {
            return false;
        };
        if entry.remote.map(|owner| owner.replica) != replica {
            return false;
        }
        entry.participant.apply(&update.event);
        true
    }

    pub(super) fn relay_event(&mut self, replica: ReplicaId, event: PeerEvent) {
        if let PeerEvent::Presence(update) = &event
            && !self.update(Some(replica), update)
        {
            return;
        }
        self.send(None, ServerMessage::ClientEvent(event));
    }

    pub(super) fn leave(&mut self, replica: Option<ReplicaId>, id: Uuid) {
        if self
            .entries
            .get(&id)
            .is_some_and(|entry| entry.remote.map(|owner| owner.replica) == replica)
        {
            self.entries.remove(&id);
            self.arrivals.retain(|&connection| connection != id);
            self.sockets.remove(&id);
            self.send(
                None,
                ServerMessage::Presence(PresenceSignal::Leave { connection: id }),
            );
        }
    }

    pub(super) fn expire(&mut self, now: Instant) -> Option<Instant> {
        let mut next = None;
        self.arrivals.retain(|id| {
            let Some(remote) = self.entries.get(id).and_then(|entry| entry.remote) else {
                return true;
            };
            if remote.expires > now {
                next = Some(next.map_or(remote.expires, |at: Instant| at.min(remote.expires)));
                return true;
            }
            self.entries.remove(id);
            fan_out(
                &self.sockets,
                None,
                ServerMessage::Presence(PresenceSignal::Leave { connection: *id }),
            );
            false
        });
        next
    }

    pub(super) fn close(self) -> impl Iterator<Item = Uuid> {
        self.sockets.into_iter().map(|(id, socket)| {
            socket.close();
            id
        })
    }

    pub(super) fn send(&self, except: Option<Uuid>, message: ServerMessage) {
        fan_out(&self.sockets, except, message);
    }
}

fn fan_out(sockets: &ProjectSockets, except: Option<Uuid>, message: ServerMessage) {
    let message = Arc::new(message);
    for (&id, socket) in sockets {
        if Some(id) != except {
            socket.send(Arc::clone(&message));
        }
    }
}
