//! API stop ordering while HTTP, builds and links finish.

use std::cell::Cell;

use futures_util::poll;
use mkc_publications::build_worker::service::BuildShutdown;
use tokio::sync::oneshot;

use super::serve_with_handoff;

#[tokio::test]
async fn shutdown_signals_builds_during_http_drain_and_waits_for_handoff() {
    let shutdown = BuildShutdown::default();
    let (request_stop, signal) = oneshot::channel::<()>();
    let (signal_received, received) = oneshot::channel::<()>();
    let (finish_request, request) = oneshot::channel::<()>();
    let (finish_handoff, handoff) = oneshot::channel::<()>();
    let (builds_stopping, stopping) = oneshot::channel::<()>();
    let (links_stopping, links_close_started) = oneshot::channel::<()>();
    let (finish_link_close, link_close) = oneshot::channel::<()>();
    let (request_closed, closed) = oneshot::channel::<()>();
    let request_open = Cell::new(false);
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
    };
    let signal = async {
        assert_eq!(signal.await, Ok(()));
        assert_eq!(signal_received.send(()), Ok(()));
        Ok(())
    };
    let links = async {
        assert!(request_open.get());
        assert_eq!(links_stopping.send(()), Ok(()));
        assert_eq!(link_close.await, Ok(()));
    };
    let serve = serve_with_handoff(shutdown.clone(), signal, serving, builds, links);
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
    tokio::select! {
        result = &mut serve => panic!("the server must stay open while links close: {result:?}"),
        started = links_close_started => assert_eq!(started, Ok(())),
    }

    assert_eq!(finish_request.send(()), Ok(()));
    tokio::select! {
        biased;
        result = &mut serve => panic!("the build hand-off is still active: {result:?}"),
        closed = closed => assert_eq!(closed, Ok(())),
    }
    assert!(poll!(serve.as_mut()).is_pending());
    assert!(!request_open.get());

    assert_eq!(finish_handoff.send(()), Ok(()));
    assert!(
        poll!(serve.as_mut()).is_pending(),
        "link closes must still hold shutdown open"
    );
    assert_eq!(finish_link_close.send(()), Ok(()));
    assert!(serve.await.is_ok());
}
