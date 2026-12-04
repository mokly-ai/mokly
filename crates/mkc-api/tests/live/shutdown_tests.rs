//! API graceful shutdown while the final relay publication is in flight.

use std::sync::{Arc, Mutex};

use mkc_live::memory::MemoryRelay;
use mkc_live_interface::error::{ErrorResultExt, Result};
use mkc_live_interface::relay::{InboundEvent, LiveRelay, RelayShutdown, TickBatch};
use tokio::sync::{broadcast, oneshot, watch};

use super::fixtures::{MEMBER_TOKEN, PUBLIC};
use super::harness::{Harness, close_code, receive};

#[tokio::test]
async fn the_api_waits_for_the_final_departure_after_closing_live_sockets() {
    let (observed, batch) = oneshot::channel();
    let (release, held) = oneshot::channel();
    let relay = Arc::new(MemoryRelay::default());
    let transport = Arc::new(HeldRelay {
        inner: relay.clone(),
        completion: Mutex::new(Some(HeldPublication {
            observed,
            release: held,
        })),
    });
    let Some(mut app) = Harness::start_with_transport(relay, transport) else {
        return;
    };
    let mut reader = app.open(PUBLIC, MEMBER_TOKEN).await;

    app.stop.cancel();
    assert_eq!(close_code(receive(&mut reader).await), 1001);
    let final_batch = tokio::select! {
        biased;
        done = &mut app.finished => panic!("the API exited before the relay completed: {done:?}"),
        batch = batch => batch.expect("the API exited before the relay completed"),
    };
    assert_eq!(final_batch.projects[&PUBLIC].left.len(), 1);
    assert_eq!(
        app.finished.try_recv(),
        Err(oneshot::error::TryRecvError::Empty)
    );

    release.send(()).unwrap();
    assert_eq!((&mut app.finished).await, Ok(()));
}

struct HeldRelay {
    inner: Arc<MemoryRelay>,
    completion: Mutex<Option<HeldPublication>>,
}

struct HeldPublication {
    observed: oneshot::Sender<TickBatch>,
    release: oneshot::Receiver<()>,
}

impl LiveRelay for HeldRelay {
    fn readiness(&self) -> watch::Receiver<bool> {
        self.inner.readiness()
    }

    fn publish(&self, batch: TickBatch) -> Result<()> {
        self.inner.publish(batch)
    }

    fn shutdown(&self, departures: TickBatch) -> RelayShutdown {
        let HeldPublication { observed, release } = self.completion.lock().unwrap().take().unwrap();
        Box::pin(async move {
            observed.send(departures).unwrap();
            release.await.context("release final relay publication")
        })
    }

    fn subscribe(&self) -> broadcast::Receiver<InboundEvent> {
        self.inner.subscribe()
    }
}
