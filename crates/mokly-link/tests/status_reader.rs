//! Read status NDJSON across arbitrary body chunk boundaries.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use bytes::Bytes;
use futures_util::StreamExt;
use mokly_link::host::StatusLines;
use mokly_link::wire::status::{ServeSource, ServeState, StatusLine, UnusableLine};
use mokly_link::wire::{Branch, CliVersion};

use support::chunks;

#[tokio::test]
async fn reads_known_lines_and_recovers_after_unusable_lines() {
    let large_branch = format!("{{\"type\":\"branch\",\"branch\":\"{}\"", "x".repeat(4100));
    let padding =
        "a".repeat(4096 - b"{\"type\":\"branch\",\"branch\":\"padded\",\"extra\":\"\"}\n".len());
    let body = [
        Bytes::from_static(b"{\"type\":\"serve\",\"state\":\"start"),
        Bytes::from_static(b"ing\",\"extra\":true}\n{\"type\":\"new\"}\n{\"type\":\"serve\",\"state\":\"busy\"}\n"),
        Bytes::from_static(b"not json\n{\"type\":\"branch\"}\n"),
        Bytes::from_static(b"[\"goodbye\"]\n[\"branch\",\"main\"]\n{\"type\":\"serve\",\"state\":0}\n"),
        Bytes::from_static(b"{\"type\":\"serve\",\"state\":\"ready\",\"source\":{\"checkout\":null},\"version\":\"1.2.3\"}\n"),
        Bytes::from_static(b"{\"type\":\"serve\",\"state\":\"ready\",\"source\":\"checkout\",\"version\":\"1.2\"}\n"),
        Bytes::from_static(b"{\"type\":\"serve\",\"state\":\"ready\",\"source\":\"bundled\",\"version\":\"01.2.3\"}\n"),
        Bytes::from_static(b"{\"type\":\"branch\",\"branch\":\"\"}\n{\"type\":\"branch\",\"branch\":\"topic\\nnext\"}\n"),
        Bytes::from(format!("{{\"type\":\"branch\",\"branch\":\"{}\"}}\n", "é".repeat(128))),
        Bytes::from(large_branch),
        Bytes::from_static(b"}\n{\"type\":\"branch\",\"branch\":null}\n{\"type\":\"serve\",\"state\":\"ready\",\"source\":\"bundled\","),
        Bytes::from_static(b"\"version\":\"1.2.3\"}\n{\"type\":\"serve\",\"state\":\"stopped\",\"retryInSeconds\":5}\n"),
        Bytes::from(format!("{{\"type\":\"branch\",\"branch\":\"padded\",\"extra\":\"{padding}\"}}\n")),
        Bytes::from(format!("{{\"type\":\"branch\",\"branch\":\"padded\",\"extra\":\"{padding}a\"}}\n")),
        Bytes::from_static(b"{\"type\":\"goodbye\"}\n{\"type\":\"goodbye\"}"),
    ];
    let starting = StatusLine::Serve(ServeState::Starting);
    let detached = StatusLine::Branch(None);
    let ready = StatusLine::Serve(ServeState::Ready {
        source: ServeSource::Bundled,
        version: CliVersion::new("1.2.3").unwrap(),
    });
    let stopped = StatusLine::Serve(ServeState::Stopped {
        retry_in_seconds: 5,
    });
    let padded = StatusLine::Branch(Some(Branch::new("padded").unwrap()));

    let mut lines = StatusLines::new(chunks(body.clone()));
    let mut reads = Vec::new();
    while let Some(read) = lines.read().await {
        reads.push(read);
    }
    assert_eq!(
        reads,
        [
            Ok(starting.clone()),
            Err(UnusableLine::Malformed),
            Err(UnusableLine::InvalidField),
            Err(UnusableLine::Malformed),
            Err(UnusableLine::Malformed),
            Err(UnusableLine::InvalidField),
            Err(UnusableLine::InvalidField),
            Err(UnusableLine::InvalidField),
            Err(UnusableLine::InvalidField),
            Err(UnusableLine::InvalidField),
            Err(UnusableLine::InvalidField),
            Err(UnusableLine::InvalidField),
            Err(UnusableLine::TooLarge),
            Ok(detached.clone()),
            Ok(ready.clone()),
            Ok(stopped.clone()),
            Ok(padded.clone()),
            Err(UnusableLine::TooLarge),
            Ok(StatusLine::Goodbye),
        ]
    );
    assert_eq!(
        StatusLines::new(chunks(body)).collect::<Vec<_>>().await,
        [
            starting,
            detached,
            ready,
            stopped,
            padded,
            StatusLine::Goodbye
        ]
    );
}
