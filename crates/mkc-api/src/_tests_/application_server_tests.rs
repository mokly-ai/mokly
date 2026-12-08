//! API stop ordering while HTTP drains, build hand-off finishes, and the stop
//! work drains last.

use std::cell::Cell;

use futures_util::poll;
use mkc_publications::build_worker::service::BuildShutdown;
use tokio::sync::oneshot;

use super::serve_with_handoff;

#[tokio::test]
async fn shutdown_signals_builds_during_http_drain_and_drains_after_handoff() {
    let shutdown = BuildShutdown::default();
    let (request_stop, signal) = oneshot::channel::<()>();
    let (signal_received, received) = oneshot::channel::<()>();
    let (finish_request, request) = oneshot::channel::<()>();
    let (finish_handoff, handoff) = oneshot::channel::<()>();
    let (builds_stopping, stopping) = oneshot::channel::<()>();
    let (request_closed, closed) = oneshot::channel::<()>();
    let (drain_waiting, waiting) = oneshot::channel::<()>();
    let (release_drain, released) = oneshot::channel::<()>();
    let request_open = Cell::new(false);
    let handoff_open = Cell::new(true);
    let drain_started = Cell::new(false);
    let serving = async {
        request_open.set(true);
        assert_eq!(request.await, Ok(()));
        request_open.set(false);
        assert_eq!(request_closed.send(()), Ok(()));
        Ok(())
    };
    let builds = async {
        shutdown.wait().await;
        assert!(request_open.get());
        assert_eq!(builds_stopping.send(()), Ok(()));
        assert_eq!(handoff.await, Ok(()));
        handoff_open.set(false);
    };
    let drain = async {
        drain_started.set(true);
        assert!(!request_open.get(), "the drain must follow the HTTP drain");
        assert!(!handoff_open.get(), "the drain must follow the hand-off");
        assert_eq!(drain_waiting.send(()), Ok(()));
        assert_eq!(released.await, Ok(()));
    };
    let signal = async {
        assert_eq!(signal.await, Ok(()));
        assert_eq!(signal_received.send(()), Ok(()));
    };
    let serve = serve_with_handoff(shutdown.clone(), signal, serving, builds, drain);
    tokio::pin!(serve);
    assert!(poll!(serve.as_mut()).is_pending());
    assert!(request_open.get());

    assert_eq!(request_stop.send(()), Ok(()));
    tokio::select! {
        result = &mut serve => panic!("the server must stay open after the signal: {result:?}"),
        received = received => assert_eq!(received, Ok(())),
    }
    assert!(
        shutdown.requested(),
        "builds must receive the stop while HTTP drains"
    );
    tokio::select! {
        result = &mut serve => panic!("the server must stay open during hand-off: {result:?}"),
        stopped = stopping => assert_eq!(stopped, Ok(())),
    }

    assert_eq!(finish_request.send(()), Ok(()));
    tokio::select! {
        biased;
        result = &mut serve => panic!("the build hand-off is still active: {result:?}"),
        closed = closed => assert_eq!(closed, Ok(())),
    }
    assert!(poll!(serve.as_mut()).is_pending());
    assert!(!request_open.get());
    assert!(!drain_started.get(), "the drain must wait for the hand-off");

    assert_eq!(finish_handoff.send(()), Ok(()));
    tokio::select! {
        biased;
        result = &mut serve => panic!("the stop must wait for the drain: {result:?}"),
        waiting = waiting => assert_eq!(waiting, Ok(())),
    }
    assert!(
        poll!(serve.as_mut()).is_pending(),
        "the stop must end only after the drain ends"
    );

    assert_eq!(release_drain.send(()), Ok(()));
    assert!(serve.await.is_ok());
}
