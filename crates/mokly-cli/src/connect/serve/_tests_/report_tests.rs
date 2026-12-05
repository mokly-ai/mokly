//! Recognize readiness after a valid listening line and ignore unrelated data.

use super::JsonReport;

#[test]
fn connect_json_report_waits_for_ready_after_listening() {
    let mut report = JsonReport::default();
    assert_eq!(report.ready(br#"{"state":"ready"}"#), None);
    assert_eq!(
        report.ready(br#"{"state":"listening","url":"http://127.0.0.1:43127","extra":true}"#),
        None
    );
    for line in [
        "Mokly listening at http://127.0.0.1:1",
        r#"{"state":"unknown","url":"http://127.0.0.1:1"}"#,
        r#"{"state":"failed"}"#,
        r#"{"state":"stopped"}"#,
        r#"{"state":"listening","url":"http://192.0.2.1:43127"}"#,
    ] {
        assert_eq!(report.ready(line.as_bytes()), None, "{line}");
    }
    assert_eq!(
        report.ready(br#"{"state":"ready","extra":42}"#),
        Some("127.0.0.1:43127".parse().unwrap()),
        "ready must release the earlier loopback address"
    );
    assert_eq!(report.ready(br#"{"state":"ready"}"#), None);
}

#[test]
fn connect_json_report_ignores_non_loopback_and_oversized_listening_lines() {
    let huge = format!(
        r#"{{"state":"listening","url":"http://127.0.0.1:1","extra":"{}"}}"#,
        "a".repeat(1024)
    );
    for line in [
        r#"{"state":"listening","url":"https://127.0.0.1:1"}"#,
        r#"{"state":"listening","url":"http://192.0.2.1:1"}"#,
        r#"{"state":"listening","url":"http://127.0.0.1:1/path"}"#,
        r#"{"state":"listening"}"#,
        "Mokly listening at http://127.0.0.1:1",
        &huge,
    ] {
        let mut report = JsonReport::default();
        assert_eq!(report.ready(line.as_bytes()), None, "{line}");
        assert_eq!(report.ready(br#"{"state":"ready"}"#), None, "{line}");
    }
    let mut report = JsonReport::default();
    let listening = r#"{"state":"listening","url":"http://[::1]:43127"}"#;
    let boundary = format!("{listening:1023}\n");
    assert_eq!(report.ready(boundary.as_bytes()), None);
    assert_eq!(
        report.ready(br#"{"state":"ready"}"#),
        Some("[::1]:43127".parse().unwrap()),
        "a loopback listening line at the byte limit must be accepted"
    );
}
