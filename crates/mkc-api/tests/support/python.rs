//! Validate captured smoke responses with the same helper as Rust HTTP tests.

use std::process::Output;

use serde::Deserialize;
use serde_json::Value;

use crate::support::response_validation::validate;

#[derive(Deserialize)]
struct CapturedResponse {
    method: String,
    path: String,
    status: u16,
    body: Value,
}

pub(crate) fn validate_output(output: &Output) -> String {
    let text = String::from_utf8_lossy(&output.stdout);
    let mut report = String::new();
    let mut captures = Vec::new();
    for line in text.lines() {
        if let Some(record) = line.strip_prefix("CONTRACT_CAPTURE ") {
            captures.push(record);
        } else {
            report.push_str(line);
            report.push('\n');
        }
    }
    report.push_str(&String::from_utf8_lossy(&output.stderr));
    assert!(output.status.success(), "{report}");
    for capture in &captures {
        let record: CapturedResponse = serde_json::from_str(capture).unwrap();
        validate(
            &record.method,
            &record.path,
            record.status,
            &serde_json::to_vec(&record.body).unwrap(),
        );
    }
    let count = captures.len();
    assert!(count > 0, "Python smoke must exercise response validation");
    report.push_str(&format!(
        "Validated {count} JSON responses from the Python smoke.\n"
    ));
    report
}
