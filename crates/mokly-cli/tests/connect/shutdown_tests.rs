//! Check the order of graceful and forced shutdown.

use std::task::Poll;

use futures_util::{StreamExt, poll};
use http::{Method, StatusCode};
use mokly_link::host::ChannelError;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use mokly_link::wire::Branch;
use mokly_link::wire::status::{ServeState, StatusLine};

use super::doubles::{Running, prepared};
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::guarded;
use super::run_tests::next_serve;

#[tokio::test]
async fn connect_sends_goodbye_while_serve_stops_then_closes_normally() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let mut run = Running::start(prepared(&host.endpoint));
        let serve = run.starts.recv().await.unwrap();
        let link = host.opened.recv().await.unwrap();
        let mut ended = link.ended;
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        let _runner = link.link.open_runner().await.unwrap();
        assert!(matches!(
            link.link.open_runner().await,
            Err(ChannelError::Refused {
                status: StatusCode::CONFLICT
            })
        ));
        run.stop.request();
        serve.stopped.await.unwrap();
        assert_eq!(
            status.next().await,
            Some(StatusLine::Branch(Some(Branch::new("main").unwrap())))
        );
        assert_eq!(status.next().await, Some(StatusLine::Goodbye));
        assert_eq!(poll!(&mut ended), Poll::Pending);
        serve.release.send(()).unwrap();
        assert_eq!(
            ended.await,
            LinkEnd::PeerClosed(Close {
                code: CloseCode::NORMAL,
                reason: String::new()
            })
        );
        assert_eq!(status.next().await, None);
        assert_eq!((&mut run.task).await.unwrap(), 0);
    })
    .await;
}

#[tokio::test]
async fn connect_stops_with_success_before_the_exchange_answers() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::HangingBody], vec![]).await;
        let mut run = Running::start(prepared(&host.endpoint));
        assert_eq!(host.requests.recv().await.unwrap().method, Method::POST);
        run.stop.request();
        assert_eq!((&mut run.task).await.unwrap(), 0);
        assert!(run.starts.try_recv().is_err());
        assert!(run.output.lines(true).is_empty());
    })
    .await;
}

#[tokio::test]
async fn connect_second_stop_ends_while_serve_is_still_stopping() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let mut run = Running::start(prepared(&host.endpoint));
        let serve = run.starts.recv().await.unwrap();
        let _link = host.opened.recv().await.unwrap();
        run.stop.request();
        serve.stopped.await.unwrap();
        assert!(poll!(&mut run.task).is_pending());
        run.stop.force();
        assert_eq!((&mut run.task).await.unwrap(), 0);
        assert_eq!(serve.release.send(()), Err(()));
    })
    .await;
}
