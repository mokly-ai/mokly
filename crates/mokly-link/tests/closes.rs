//! Close codes, reasons, and goodbye ordering.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use futures_util::StreamExt;
use mokly_link::host::HostClose;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use mokly_link::wire::Branch;
use mokly_link::wire::status::{ServeState, StatusLine};

use support::{Handler, idle_barrier, pair, publish_branch_lines};

#[tokio::test]
async fn host_close_codes_and_utf8_safe_reasons_reach_machine() {
    let cut = "a".repeat(122);
    let long_reason = format!("{cut}{}", "é".repeat(39));
    for (action, code, reason) in [
        (HostClose::ShuttingDown, 1001, "".to_owned()),
        (
            HostClose::Ended("finished".to_owned()),
            4403,
            "finished".to_owned(),
        ),
        (
            HostClose::Replaced("replacement".to_owned()),
            4409,
            "replacement".to_owned(),
        ),
        (HostClose::Ended(long_reason), 4403, cut),
    ] {
        let (handler, _) = Handler::echo();
        let pair = pair(handler).await;
        let _status = pair.host.link.open_status().await.unwrap();
        pair.host.link.close(action);
        let expected = Close {
            code: CloseCode(code),
            reason,
        };
        assert_eq!(pair.host.ended.await, LinkEnd::Closed(expected.clone()));
        assert_eq!(pair.machine.await.unwrap(), LinkEnd::PeerClosed(expected));
    }
}

#[tokio::test(start_paused = true)]
async fn machine_drains_status_and_goodbye_before_sending_close_1000() {
    let (handler, _) = Handler::echo();
    let pair = pair(handler).await;
    let mut status = pair.host.link.open_status().await.unwrap();
    assert_eq!(
        status.next().await,
        Some(StatusLine::Serve(ServeState::Starting))
    );
    assert_eq!(
        status.next().await,
        Some(StatusLine::Branch(Some(Branch::new("main").unwrap())))
    );
    // Fill the 1 MiB window, with one more batch still pending.
    let count = 4_112;
    let branch = publish_branch_lines(&pair.status, count).await;
    let last = Branch::new("final-branch").unwrap();
    pair.status.set_branch(Some(last.clone()));
    pair.status.set_serve(ServeState::Stopped {
        retry_in_seconds: 2,
    });
    pair.status.goodbye();
    pair.closer.close();
    idle_barrier().await;
    assert!(
        !pair.machine.is_finished(),
        "the machine closed before the blocked status body could drain"
    );

    for index in 0..count {
        assert_eq!(
            status.next().await,
            Some(StatusLine::Branch(Some(branch.clone()))),
            "queued line {index}"
        );
    }
    assert_eq!(status.next().await, Some(StatusLine::Branch(Some(last))));
    assert_eq!(
        status.next().await,
        Some(StatusLine::Serve(ServeState::Stopped {
            retry_in_seconds: 2
        }))
    );
    assert_eq!(status.next().await, Some(StatusLine::Goodbye));
    let expected = Close {
        code: CloseCode(1000),
        reason: String::new(),
    };
    assert_eq!(pair.host.ended.await, LinkEnd::PeerClosed(expected.clone()));
    assert_eq!(pair.machine.await.unwrap(), LinkEnd::Closed(expected));
    assert_eq!(status.next().await, None);
}

#[tokio::test(start_paused = true)]
async fn machine_flushes_goodbye_when_the_status_window_only_allows_a_prefix() {
    let (handler, _) = Handler::echo();
    let pair = pair(handler).await;
    let mut status = pair.host.link.open_status().await.unwrap();

    let count = 4_095;
    let branch = publish_branch_lines(&pair.status, count).await;
    // The initial lines, the 4,095 lines of 256 bytes, and this line leave
    // three bytes of the 1 MiB window for the goodbye.
    let last = Branch::new("y".repeat(
        256 - 30
            - 3
            - b"{\"type\":\"serve\",\"state\":\"starting\"}\n".len()
            - b"{\"type\":\"branch\",\"branch\":\"main\"}\n".len(),
    ))
    .unwrap();
    pair.status.set_branch(Some(last.clone()));
    idle_barrier().await;
    pair.status.goodbye();
    pair.closer.close();
    idle_barrier().await;

    assert!(
        !pair.machine.is_finished(),
        "the machine closed with only a prefix of goodbye in the HTTP/2 window"
    );
    assert_eq!(
        status.next().await,
        Some(StatusLine::Serve(ServeState::Starting))
    );
    assert_eq!(
        status.next().await,
        Some(StatusLine::Branch(Some(Branch::new("main").unwrap())))
    );
    for i in 0..count {
        assert_eq!(
            status.next().await,
            Some(StatusLine::Branch(Some(branch.clone()))),
            "line {i}"
        );
    }
    assert_eq!(status.next().await, Some(StatusLine::Branch(Some(last))));
    assert_eq!(status.next().await, Some(StatusLine::Goodbye));
    let close = Close {
        code: CloseCode(1000),
        reason: String::new(),
    };
    assert_eq!(pair.host.ended.await, LinkEnd::PeerClosed(close.clone()));
    assert_eq!(pair.machine.await.unwrap(), LinkEnd::Closed(close));
}
