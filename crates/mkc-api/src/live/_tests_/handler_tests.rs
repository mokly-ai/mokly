//! Shutdown timing through the live server.

use std::future::pending;
use std::sync::Arc;
use std::task::Poll;
use std::time::Duration;

use futures_util::poll;
use mkc_live_interface::relay::{LiveRelayMock, RelayShutdown};
use tokio::sync::{broadcast, watch};
use tokio::time::advance;
use unimock::{MockFn, Unimock, matching};

use crate::error::Result;
use crate::live_clock::TokioLiveClock;

use super::LiveComposition;

#[tokio::test(start_paused = true)]
async fn a_stalled_relay_only_holds_shutdown_until_five_seconds_from_start() -> Result<()> {
    let (_readiness, ready) = watch::channel(true);
    let (_inbound, subscription) = broadcast::channel(1);
    let relay = Unimock::new((
        LiveRelayMock::readiness
            .some_call(matching!())
            .returns(ready),
        LiveRelayMock::subscribe
            .some_call(matching!())
            .returns(subscription),
        LiveRelayMock::shutdown
            .some_call(matching!(_))
            .answers(&|_, _| -> RelayShutdown { Box::pin(pending()) }),
    ));
    let server = LiveComposition {
        access: Arc::new(Unimock::new(())),
        clock: Arc::new(TokioLiveClock),
        relay: Some(Arc::new(relay)),
        event_kinds: &[],
    }
    .start("")?;

    server.shutdown();
    advance(Duration::from_secs(3)).await;
    let wait = server.wait();
    tokio::pin!(wait);
    assert_eq!(
        poll!(wait.as_mut()),
        Poll::Pending,
        "the relay can still finish"
    );

    advance(Duration::from_millis(1_999)).await;
    assert_eq!(
        poll!(wait.as_mut()),
        Poll::Pending,
        "the relay has one millisecond left",
    );

    advance(Duration::from_millis(1)).await;
    assert_eq!(
        poll!(wait.as_mut()),
        Poll::Ready(()),
        "shutdown must finish five seconds after it started",
    );
    Ok(())
}
