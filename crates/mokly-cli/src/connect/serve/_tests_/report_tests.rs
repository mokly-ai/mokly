//! Check the plain readiness line against unrelated stdout.

use super::{PlainReport, ServeReport};

#[test]
fn connect_plain_report_keeps_only_loopback_readiness() {
    let report: &dyn ServeReport = &PlainReport;
    let expected = "127.0.0.1:43127".parse().unwrap();
    assert_eq!(
        report.ready("Mokly listening at http://127.0.0.1:43127"),
        Some(expected)
    );
    assert_eq!(
        report.ready("Mokly listening at http://127.0.0.1:43127 (watching)"),
        Some(expected)
    );
    for line in [
        "Preparing catalogue",
        "Mokly listening at http://192.0.2.1:43127",
    ] {
        assert_eq!(report.ready(line), None, "{line}");
    }
}
