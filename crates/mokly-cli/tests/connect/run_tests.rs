//! Exercise Connect through a real exchange and WebSocket host.

use std::time::Duration;

use futures_util::StreamExt;
use http::Method;
use mokly_cli::connect::checkout::BranchValue;
use mokly_link::host::{HostClose, StatusLines};
use mokly_link::wire::status::{ServeSource, ServeState, StatusLine};
use mokly_link::wire::{Branch, CliVersion};
use serde_json::Value;

use super::doubles::{Running, prepared};
use super::host::{CODE, ExchangeReply, TOKEN, TestHost, UpgradeReply, assert_bearer};
use super::http::guarded;

#[tokio::test]
async fn connect_refusals_end_before_serve_and_only_print_public_details() {
    guarded(async {
        for (reply, detail) in [
            (ExchangeReply::Status(403, None), "[mokly/connect-refused] The host refused the exchange with status 403.\n"),
            (ExchangeReply::Status(426, None), "[mokly/connect-unsupported-version] The host does not support link version 1. Run `npm install @mokly/mokly@latest`, then retry.\n"),
            (ExchangeReply::Status(400, None), "[mokly/connect-refused] The host refused the exchange with status 400.\n"),
            (ExchangeReply::Invalid, "[mokly/connect-refused] The host answered the exchange with an invalid link.\n"),
            (ExchangeReply::Status(429, Some("+3")), "[mokly/connect-refused] The host refused the exchange with status 429.\n"),
            (ExchangeReply::Redirect, "[mokly/connect-refused] The host refused the exchange with status 307.\n"),
        ] {
            let mut host = TestHost::start(vec![reply], vec![]).await;
            let mut run = Running::start(prepared(&host.endpoint));
            assert_eq!((&mut run.task).await.unwrap(), 1, "{detail}");
            assert_eq!(run.output.lines(true), [detail]);
            assert!(run.output.lines(false).is_empty());
            assert!(run.starts.try_recv().is_err());
            assert_eq!(host.requests.recv().await.unwrap().uri.path(), "/exchange%2Fpath");
            assert!(host.requests.try_recv().is_err());
        }
    }).await;
}

#[tokio::test]
async fn connect_retries_with_one_backoff_and_keeps_status_and_token_after_reconnect() {
    guarded(async {
        let mut host = TestHost::start(
            vec![
                ExchangeReply::Disconnect,
                ExchangeReply::Status(500, None),
                ExchangeReply::Status(502, None),
                ExchangeReply::Status(504, None),
                ExchangeReply::Status(503, Some("45")),
                ExchangeReply::Status(429, Some("3")),
                ExchangeReply::Accept,
            ],
            vec![
                UpgradeReply::Refused(503, Some("44")),
                UpgradeReply::Open,
                UpgradeReply::Open,
            ],
        )
        .await;
        let mut run = Running::start(prepared(&host.endpoint));
        let serve = run.starts.recv().await.unwrap();
        let first = host.opened.recv().await.unwrap();
        let mut lines = first.link.open_status().await.unwrap();
        assert_eq!(
            lines.next().await,
            Some(StatusLine::Serve(ServeState::Starting))
        );
        assert_eq!(
            lines.next().await,
            Some(StatusLine::Branch(Some(Branch::new("main").unwrap())))
        );
        serve.ready("127.0.0.1:43127".parse().unwrap());
        let ready = ServeState::Ready {
            source: ServeSource::Bundled,
            version: CliVersion::new("1.2.3").unwrap(),
        };
        assert_eq!(next_serve(&mut lines).await, ready);

        first.link.close(HostClose::ShuttingDown);
        let _ = first.ended.await;
        let second = host.opened.recv().await.unwrap();
        let mut lines = second.link.open_status().await.unwrap();
        assert_eq!(lines.next().await, Some(StatusLine::Serve(ready)));
        assert_eq!(
            lines.next().await,
            Some(StatusLine::Branch(Some(Branch::new("main").unwrap())))
        );
        second
            .link
            .close(HostClose::Replaced(format!("{CODE}\t{TOKEN}")));
        serve.finish().await;
        assert_eq!((&mut run.task).await.unwrap(), 0);

        for _ in 0..7 {
            assert_eq!(host.requests.recv().await.unwrap().method, Method::POST);
        }
        for _ in 0..3 {
            assert_bearer(&host.requests.recv().await.unwrap());
        }
        assert!(host.requests.try_recv().is_err());
        assert!(run.starts.try_recv().is_err());
        assert_eq!(
            *run.waiting.lock().unwrap(),
            [
                Duration::from_millis(500),
                Duration::from_secs(1),
                Duration::from_secs(2),
                Duration::from_secs(4),
                Duration::from_secs(45),
                Duration::from_secs(15),
                Duration::from_secs(44),
                Duration::from_millis(500),
            ]
        );
        let output = run.output.lines(false);
        let delays: Vec<_> = output
            .iter()
            .filter(|line| line.contains("reconnecting"))
            .map(String::as_str)
            .collect();
        assert_eq!(
            delays,
            [1, 1, 2, 4, 45, 15, 44, 1]
                .map(|seconds| format!("Mokly connect reconnecting in {seconds} s\n"))
        );
        let linked: Vec<_> = output
            .iter()
            .filter(|line| line.contains("linked:"))
            .collect();
        assert_eq!(
            linked,
            [&"Mokly connect linked: https://viewer.example/[redacted]/[redacted]\n".to_owned(); 2]
        );
        assert_eq!(
            output.last().unwrap(),
            "Mokly connect ended by the host: [redacted]\\u0009[redacted]\n"
        );
    })
    .await;
}

#[tokio::test]
async fn connect_host_end_stops_serve_after_401_or_close_4403() {
    guarded(async {
        for rejected in [true, false] {
            let upgrade = if rejected {
                UpgradeReply::Refused(401, None)
            } else {
                UpgradeReply::Open
            };
            let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![upgrade]).await;
            let mut run = Running::start(prepared(&host.endpoint));
            let serve = run.starts.recv().await.unwrap();
            let link = if rejected {
                None
            } else {
                let link = host.opened.recv().await.unwrap();
                let _status = link.link.open_status().await.unwrap();
                link.link.close(HostClose::Ended("maintenance".into()));
                Some(link)
            };
            serve.finish().await;
            assert_eq!((&mut run.task).await.unwrap(), 0);
            let reason = if rejected {
                "token not accepted"
            } else {
                "maintenance"
            };
            assert_eq!(
                run.output.lines(false).last().unwrap(),
                &format!("Mokly connect ended by the host: {reason}\n")
            );
            assert!(run.waiting.lock().unwrap().is_empty());
            if let Some(link) = link {
                let _ = link.ended.await;
            }
        }
    })
    .await;
}

#[tokio::test]
async fn connect_reports_branch_changes_and_warns_for_each_invalid_name() {
    guarded(async {
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let mut input = prepared(&host.endpoint);
        input.checkout.local.branch = BranchValue::Invalid(b"invalid first name".to_vec());
        let mut run = Running::start(input);
        let captured = host.requests.recv().await.unwrap();
        assert_eq!(
            serde_json::from_slice::<Value>(&captured.body).unwrap()["branch"],
            Value::Null
        );
        let link = host.opened.recv().await.unwrap();
        let serve = run.starts.recv().await.unwrap();
        let mut status = link.link.open_status().await.unwrap();
        assert_eq!(next_serve(&mut status).await, ServeState::Starting);
        assert_eq!(status.next().await, Some(StatusLine::Branch(None)));

        let feature = Branch::new("feature").unwrap();
        *run.branch.0.lock().unwrap() = (b"new HEAD".to_vec(), BranchValue::Named(feature.clone()));
        release_branch_poll(&mut run).await;
        assert_eq!(status.next().await, Some(StatusLine::Branch(Some(feature))));
        *run.branch.0.lock().unwrap() =
            (b"invalid HEAD".to_vec(), BranchValue::Invalid(vec![0xff]));
        release_branch_poll(&mut run).await;
        assert_eq!(status.next().await, Some(StatusLine::Branch(None)));
        link.link.close(HostClose::Ended("done".into()));
        serve.finish().await;
        assert_eq!((&mut run.task).await.unwrap(), 0);
        let warnings = run.output.lines(false);
        assert_eq!(
            warnings
                .iter()
                .filter(|line| line.as_str()
                    == "Mokly connect branch name not sent: it breaks the branch grammar\n")
                .count(),
            2
        );
    })
    .await;
}

/// Release the next wait of the branch watcher, which must still wait for it.
async fn release_branch_poll(run: &mut Running) {
    let poll = run.branch_pauses.recv().await.unwrap();
    assert_eq!(
        poll.release.send(()),
        Ok(()),
        "the branch watcher stopped waiting before its release"
    );
}

pub(super) async fn next_serve(lines: &mut StatusLines) -> ServeState {
    loop {
        if let StatusLine::Serve(state) = lines.next().await.expect("expected a serve state") {
            return state;
        }
    }
}
