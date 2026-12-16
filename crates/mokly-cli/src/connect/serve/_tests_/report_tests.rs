//! Check readiness, line limits, and the exit outcome in a Serve report.

use std::net::SocketAddr;
use std::pin::pin;
use std::sync::{Arc, Mutex};

use futures_util::poll;
use tokio::io::{AsyncWriteExt, BufReader, duplex};

use crate::connect::lines::{Output, Reporter};
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

use super::{JsonReport, ReportOutcome};

#[derive(Default)]
struct Recorded(Mutex<Vec<String>>);

impl Output for Recorded {
    fn stdout(&self, text: &SafeText) {
        panic!("unexpected stdout: {text}");
    }

    fn stderr(&self, text: &SafeText) {
        self.0.lock().unwrap().push(text.to_string());
    }
}

fn report(output: Arc<Recorded>) -> JsonReport {
    JsonReport::new(Arc::new(Reporter::new(
        output,
        Style {
            mode: Mode::Plain,
            color: false,
            ascii: false,
            columns: 80,
        },
        Redactor::default(),
    )))
}

async fn read(report: &mut JsonReport, bytes: &[u8]) -> Option<SocketAddr> {
    let mut input = BufReader::new(bytes);
    report.read_ready(&mut input).await
}

#[tokio::test]
async fn connect_json_report_waits_for_ready_after_listening() {
    let output = Arc::new(Recorded::default());
    let mut report = report(output);
    assert_eq!(
        read(
            &mut report,
            br#"{"state":"ready"}
"#
        )
        .await,
        None
    );
    assert_eq!(
        read(
            &mut report,
            br#"{"state":"listening","url":"http://127.0.0.1:43127","extra":true}
"#
        )
        .await,
        None
    );
    for line in [
        "Mokly listening at http://127.0.0.1:1\n",
        "{\"state\":\"unknown\",\"url\":\"http://127.0.0.1:1\"}\n",
        "{\"state\":\"failed\"}\n",
        "{\"state\":\"stopped\"}\n",
        "{\"state\":\"listening\",\"url\":\"http://192.0.2.1:43127\"}\n",
    ] {
        assert_eq!(read(&mut report, line.as_bytes()).await, None, "{line}");
    }
    assert_eq!(
        read(
            &mut report,
            br#"{"state":"ready","extra":42}
"#
        )
        .await,
        Some("127.0.0.1:43127".parse().unwrap()),
        "ready must release the earlier loopback address"
    );
    assert_eq!(
        read(
            &mut report,
            br#"{"state":"ready"}
"#
        )
        .await,
        None
    );
}

#[tokio::test]
async fn connect_json_report_ignores_non_loopback_and_oversized_listening_lines() {
    let huge = format!(
        "{{\"state\":\"listening\",\"url\":\"http://127.0.0.1:1\",\"extra\":\"{}\"}}\n",
        "a".repeat(1024)
    );
    for line in [
        "{\"state\":\"listening\",\"url\":\"https://127.0.0.1:1\"}\n".to_owned(),
        "{\"state\":\"listening\",\"url\":\"http://192.0.2.1:1\"}\n".to_owned(),
        "{\"state\":\"listening\",\"url\":\"http://127.0.0.1:1/path\"}\n".to_owned(),
        "{\"state\":\"listening\"}\n".to_owned(),
        "Mokly listening at http://127.0.0.1:1\n".to_owned(),
        huge.clone(),
    ] {
        let output = Arc::new(Recorded::default());
        let mut report = report(output);
        assert_eq!(read(&mut report, line.as_bytes()).await, None, "{line}");
        assert_eq!(
            read(
                &mut report,
                br#"{"state":"ready"}
"#
            )
            .await,
            None,
            "{line}"
        );
    }
    let output = Arc::new(Recorded::default());
    let mut report = report(output.clone());
    let listening = r#"{"state":"listening","url":"http://[::1]:43127"}"#;
    let boundary = format!("{listening:1023}\n");
    assert_eq!(read(&mut report, boundary.as_bytes()).await, None);
    assert_eq!(
        read(
            &mut report,
            br#"{"state":"ready"}
"#
        )
        .await,
        Some("[::1]:43127".parse().unwrap()),
        "a loopback listening line at the byte limit must be accepted"
    );
    assert!(
        output.0.lock().unwrap().is_empty(),
        "a line at the byte limit must not warn"
    );
}

#[tokio::test]
async fn connect_json_report_warns_once_for_an_oversized_line_and_reads_after_it() {
    let output = Arc::new(Recorded::default());
    let mut report = report(output.clone());
    let mut bytes = format!("{}\n", "x".repeat(1024)).into_bytes();
    bytes.extend_from_slice(
        br#"{"state":"listening","url":"http://127.0.0.1:43127"}
{"state":"ready"}
"#,
    );
    let mut input = BufReader::new(&bytes[..]);
    assert_eq!(
        report.read_ready(&mut input).await,
        Some("127.0.0.1:43127".parse().unwrap())
    );
    assert_eq!(
        *output.0.lock().unwrap(),
        ["! A serve report line was too long to read.\n"]
    );
}

#[tokio::test]
async fn connect_json_report_warns_once_when_an_oversized_line_spans_reads() {
    let output = Arc::new(Recorded::default());
    let mut report = report(output.clone());
    let bytes = format!("{}\n", "x".repeat(1024));
    let mut input = BufReader::with_capacity(8, bytes.as_bytes());
    assert_eq!(report.read_ready(&mut input).await, None);
    assert_eq!(
        *output.0.lock().unwrap(),
        ["! A serve report line was too long to read.\n"]
    );
}

#[tokio::test]
async fn connect_json_report_records_the_outcome_after_draining() {
    for (lines, expected) in [
        (
            "{\"state\":\"listening\",\"url\":\"http://127.0.0.1:43127\"}\n\
             {\"state\":\"ready\"}\n{\"state\":\"failed\",\"extra\":true}\n",
            ReportOutcome::Failed,
        ),
        (
            "{\"state\":\"listening\",\"url\":\"http://127.0.0.1:43127\"}\n\
             {\"state\":\"ready\"}\n",
            ReportOutcome::KnownState,
        ),
        (
            "Mokly refused its options\n{\"state\":\"unknown\"}\n",
            ReportOutcome::NoState,
        ),
    ] {
        let mut report = report(Arc::new(Recorded::default()));
        let mut stdout = BufReader::new(lines.as_bytes());
        report.read_ready(&mut stdout).await;
        report.drain(&mut stdout).await;
        assert_eq!(report.outcome(), expected, "{lines}");
    }
}

#[tokio::test]
async fn connect_json_report_retains_a_split_failure_when_read_ready_is_dropped() {
    let mut report = report(Arc::new(Recorded::default()));
    let (mut sender, reader) = duplex(128);
    let mut stdout = BufReader::new(reader);
    sender
        .write_all(
            b"{\"state\":\"listening\",\"url\":\"http://127.0.0.1:43127\"}\n{\"state\":\"fai",
        )
        .await
        .unwrap();
    {
        let mut pending = pin!(report.read_ready(&mut stdout));
        assert!(poll!(&mut pending).is_pending());
    }
    assert_eq!(report.outcome(), ReportOutcome::KnownState);

    sender.write_all(b"led\"}\n").await.unwrap();
    sender.shutdown().await.unwrap();
    report.drain(&mut stdout).await;
    assert_eq!(report.outcome(), ReportOutcome::Failed);
}
