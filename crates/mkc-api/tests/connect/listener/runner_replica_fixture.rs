//! A link listener with the production runner handler and Postgres relay.

use std::sync::Arc;

use futures_util::poll;
use mkc_api::agent_runners::RunnerCommands;
use mkc_api::agent_runners::composition::{RunnerComposition, compose};
use mkc_auth::runtime::RuntimeMock;
use mkc_live_interface::relay::LiveRelay;
use mkc_live_pg::relay::PostgresRelay;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::{Store, Transaction};
use mkc_store_pg::connection::{PgStoreFactory, PgStores, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mokly_link::socket::CloseCode;
use tokio::sync::{Notify, oneshot};
use tokio_util::task::AbortOnDropHandle;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::application_fixture::RUNNER_KEY;
use crate::fixture::{Harness, now};
use crate::machine_fixture::{Peer, guarded};

use super::fixture::Server;

/// The listener and queue writer of one replica.
pub(super) struct RunnerReplica {
    /// The loopback server that holds the machine link.
    pub(super) server: Server,
    /// The production writer that queues commands from this replica.
    pub(super) commands: Arc<dyn RunnerCommands>,
    /// Signals when this replica reads its queue.
    pub(super) queue_read: Arc<Notify>,
    _dispatcher: AbortOnDropHandle<()>,
}

impl RunnerReplica {
    /// Subscribe and finish the dispatcher's initial wake before any pump registers.
    pub(super) async fn start(database: &Harness, replica: Uuid) -> Self {
        let url = database.schema().scoped_url();
        let PgStores { store, runners } = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect_stores(url)
        .unwrap();
        let queue_read = Arc::new(Notify::new());
        let observed = Arc::new(ObservedQueue {
            store,
            read: queue_read.clone(),
        });
        let runtime = Unimock::new(RuntimeMock::now.each_call(matching!()).returns(now()))
            .no_verify_in_drop();
        let RunnerComposition {
            handler,
            wakes,
            commands,
            ..
        } = compose(
            observed,
            runners,
            &[("test-key".into(), RUNNER_KEY)],
            Arc::new(runtime),
        )
        .unwrap()
        .unwrap();

        let relay = PostgresRelay::start(url);
        guarded(async {
            relay.readiness().wait_for(|ready| *ready).await.unwrap();
        })
        .await;
        let (started, wait_started) = oneshot::channel();
        let dispatcher = AbortOnDropHandle::new(tokio::spawn(async move {
            let dispatch = wakes.dispatch(&relay);
            tokio::pin!(dispatch);
            assert!(poll!(&mut dispatch).is_pending());
            started.send(()).unwrap();
            dispatch.await;
        }));
        guarded(wait_started).await.unwrap();

        Self {
            server: Server::start(database, replica, Some(handler)).await,
            commands,
            queue_read,
            _dispatcher: dispatcher,
        }
    }

    /// Stop the replica and wait for the machine's link to close.
    pub(super) async fn shut_down(self, peer: Peer) {
        guarded(self.server.listener.shut_down()).await;
        peer.expect_peer_close(CloseCode::GOING_AWAY, "", "runner replica shut down")
            .await;
        guarded(self.server.internal).await.unwrap();
    }
}

/// Observe when the production pump's initial queue read has finished.
struct ObservedQueue {
    store: Arc<dyn Store>,
    read: Arc<Notify>,
}

impl Store for ObservedQueue {
    fn transaction(&self, work: &mut dyn Transaction) -> Result<()> {
        self.store.transaction(work)
    }

    fn read(&self, work: &mut dyn Transaction) -> Result<()> {
        self.store.read(work)?;
        self.read.notify_one();
        Ok(())
    }

    fn autocommit(&self, work: &mut dyn Transaction) -> Result<()> {
        self.store.autocommit(work)
    }
}
