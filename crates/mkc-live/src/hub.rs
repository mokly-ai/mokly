//! Start one live hub on each API replica and register its sockets.

use std::future::pending;
use std::num::NonZeroUsize;
use std::sync::Arc;
use std::time::Duration;

use mkc_domain::ids::{ProjectId, UserId};
use mkc_live_interface::error::{Error, Result};
use mkc_live_interface::presence::{Participant, ParticipantKind};
use mkc_live_interface::relay::{InboundEvent, LiveRelay, RelayShutdown, ReplicaId, TickBatch};
use parking_lot::Mutex;
use tokio::runtime::Handle;
use tokio::sync::broadcast;
use tokio::task::JoinHandle;
use tokio::time::{Instant, Interval, MissedTickBehavior, interval_at, sleep_until};
use uuid::Uuid;

use crate::connection::{ClientEventKind, Connection};
use crate::state::State;
use crate::tick::TICK_INTERVAL;

const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(10);

/// The live channel service used by the API route.
pub trait LiveHub: Send + Sync {
    /// Register a socket after the route authorizes its account and project.
    fn register(&self, project: ProjectId, user: UserId, name: String) -> Result<Connection>;

    /// Stop admitting sockets, signal close code 1001 and begin relay shutdown.
    ///
    /// The first call returns the relay's completion. The caller limits the wait.
    fn shutdown(&self) -> Option<RelayShutdown>;
}

/// A running live hub for one replica.
pub struct ReplicaHub {
    replica: ReplicaId,
    relay: Arc<dyn LiveRelay>,
    state: Arc<Mutex<State>>,
    task: JoinHandle<()>,
    event_kinds: Arc<[ClientEventKind]>,
    outbound_capacity: NonZeroUsize,
}

impl ReplicaHub {
    /// Subscribe to the relay and start the tick task.
    ///
    /// Call this on a Tokio runtime with time enabled. Each running replica
    /// uses a distinct ID. The capacity sets the message limit of each outbound queue.
    pub fn start(
        replica: ReplicaId,
        relay: Arc<dyn LiveRelay + Send + Sync>,
        event_kinds: &[ClientEventKind],
        outbound_capacity: NonZeroUsize,
    ) -> Result<Self> {
        let runtime = match Handle::try_current() {
            Ok(runtime) => runtime,
            Err(error) => return Err(Error::internal(error)),
        };
        let incoming = relay.subscribe();
        let now = Instant::now();
        let mut ticks = interval_at(now + TICK_INTERVAL, TICK_INTERVAL);
        ticks.set_missed_tick_behavior(MissedTickBehavior::Skip);
        let state = Arc::new(Mutex::new(State::default()));
        let task = runtime.spawn(run(
            Arc::clone(&state),
            replica,
            relay.clone(),
            incoming,
            ticks,
            now + HEARTBEAT_INTERVAL,
        ));
        Ok(Self {
            replica,
            relay,
            state,
            task,
            event_kinds: event_kinds.into(),
            outbound_capacity,
        })
    }
}

impl LiveHub for ReplicaHub {
    fn register(&self, project: ProjectId, user: UserId, name: String) -> Result<Connection> {
        let id = Uuid::new_v4();
        let participant = Participant {
            connection: id,
            user,
            kind: ParticipantKind::Person,
            name,
            location: None,
            view: None,
            selection: None,
        };
        let outbound = self
            .state
            .lock()
            .register(project, participant, self.outbound_capacity)?;
        Ok(Connection::new(
            id,
            project,
            user,
            Arc::clone(&self.state),
            outbound,
            self.event_kinds.clone(),
        ))
    }

    fn shutdown(&self) -> Option<RelayShutdown> {
        let mut state = self.state.lock();
        let batch = state.shutdown(self.replica)?;
        self.task.abort();
        Some(self.relay.shutdown(batch))
    }
}

impl Drop for ReplicaHub {
    fn drop(&mut self) {
        self.task.abort();
        let _ = self.state.lock().shutdown(self.replica);
    }
}

async fn run(
    state: Arc<Mutex<State>>,
    replica: ReplicaId,
    relay: Arc<dyn LiveRelay + Send + Sync>,
    mut incoming: broadcast::Receiver<InboundEvent>,
    mut ticks: Interval,
    mut heartbeat_at: Instant,
) {
    let mut subscribed = true;
    let departures = state.lock().departure_signal();
    loop {
        let expiry = state.lock().next_expiry();
        tokio::select! {
            _ = ticks.tick() => {
                let now = Instant::now();
                let heartbeat = now >= heartbeat_at;
                if heartbeat {
                    heartbeat_at = now + HEARTBEAT_INTERVAL;
                }
                let mut state = state.lock();
                let Some(batch) = state.finish_tick(replica, heartbeat) else {
                    break;
                };
                publish(relay.as_ref(), batch);
            }
            () = departures.notified() => {
                let mut state = state.lock();
                let batch = state.take_departures(replica);
                if !batch.projects.is_empty() {
                    publish(relay.as_ref(), batch);
                }
            }
            () = wait_for_expiry(expiry) => state.lock().expire(),
            event = incoming.recv(), if subscribed => {
                let event = match event {
                    Ok(event) => event,
                    Err(broadcast::error::RecvError::Lagged(_)) => InboundEvent::Gap,
                    Err(broadcast::error::RecvError::Closed) => {
                        subscribed = false;
                        tracing::warn!(?replica, "live relay subscription closed");
                        InboundEvent::Gap
                    }
                };
                let mut state = state.lock();
                if let Some(batch) = state.deliver(replica, event)
                    && !batch.projects.is_empty()
                {
                    publish(relay.as_ref(), batch);
                }
            }
        }
    }
}

async fn wait_for_expiry(expiry: Option<Instant>) {
    if let Some(expiry) = expiry {
        sleep_until(expiry).await;
    } else {
        pending::<()>().await;
    }
}

fn publish(relay: &dyn LiveRelay, batch: TickBatch) {
    let replica = batch.replica;
    if let Err(error) = relay.publish(batch) {
        tracing::warn!(?replica, %error, "live relay could not publish an update");
    }
}
