//! Each status channel ends with the machine's goodbye.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use futures_util::StreamExt;
use mokly_link::host::StatusLines;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use mokly_link::wire::Branch;
use mokly_link::wire::status::{ServeState, StatusLine};

use support::{Handler, Pair, pair};

#[tokio::test]
async fn goodbye_is_final_and_repeated_calls_are_ignored() {
    let (handler, _) = Handler::echo();
    let pair = pair(handler).await;
    let mut lines = read_snapshot(&pair).await;

    pair.status.goodbye();
    assert_eq!(lines.next().await, Some(StatusLine::Goodbye));
    pair.status.set_serve(ServeState::Stopped {
        retry_in_seconds: 2,
    });
    pair.status
        .set_branch(Some(Branch::new("after-goodbye").unwrap()));
    pair.status.goodbye();
    pair.closer.close();

    assert_eq!(
        lines.next().await,
        None,
        "a status line followed the goodbye"
    );
    assert_normal_close(pair).await;
}

#[tokio::test]
async fn status_opened_after_goodbye_gets_the_snapshot_then_goodbye() {
    let (handler, _) = Handler::echo();
    let pair = pair(handler).await;

    pair.status.goodbye();
    let mut lines = read_snapshot(&pair).await;
    pair.closer.close();

    assert_eq!(lines.next().await, Some(StatusLine::Goodbye));
    assert_eq!(lines.next().await, None);
    assert_normal_close(pair).await;
}

#[tokio::test]
async fn normal_close_sends_goodbye_when_the_caller_did_not_publish_it() {
    let (handler, _) = Handler::echo();
    let pair = pair(handler).await;
    let mut lines = read_snapshot(&pair).await;

    pair.closer.close();

    assert_eq!(lines.next().await, Some(StatusLine::Goodbye));
    assert_eq!(lines.next().await, None);
    assert_normal_close(pair).await;
}

async fn read_snapshot(pair: &Pair) -> StatusLines {
    let mut lines = pair.host.link.open_status().await.unwrap();
    assert_eq!(
        lines.next().await,
        Some(StatusLine::Serve(ServeState::Starting))
    );
    assert_eq!(
        lines.next().await,
        Some(StatusLine::Branch(Some(Branch::new("main").unwrap())))
    );
    lines
}

async fn assert_normal_close(pair: Pair) {
    let close = Close {
        code: CloseCode(1000),
        reason: String::new(),
    };
    assert_eq!(pair.host.ended.await, LinkEnd::PeerClosed(close.clone()));
    assert_eq!(pair.machine.await.unwrap(), LinkEnd::Closed(close));
}
