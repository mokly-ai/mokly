//! A panic of a tool call writes only redacted warning lines on standard error.

use serde_json::json;

use super::{FakeBrowser, INDEX, INITIALIZE, exit, request, serving, start};

/// A quote, which the text of a debug form escapes.
const TOKEN: &str = "private\"key-of-the-agent";

#[test]
fn a_panic_of_a_tool_call_is_one_redacted_warning_line_with_its_place() {
    let serve = serving(INDEX);
    let browser = FakeBrowser::write();
    let (child, mut input, mut answers) = start(|command| {
        command
            .env("MOKLY_SERVE_ORIGIN", &serve)
            .env("MOKLY_BROWSER", browser.program())
            .env("MOKLY_TOKEN", TOKEN)
            .env(
                "MOKLY_TEST_MCP_PANIC",
                format!("the key {TOKEN}\nand \u{1b}[31m"),
            );
    });
    request(&mut input, &mut answers, INITIALIZE);
    let rendered = request(
        &mut input,
        &mut answers,
        r#"{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"render_entry","arguments":{"path":"guide/start"}}}"#,
    );
    assert_eq!(rendered["error"]["code"], json!(-32603));
    {
        let _closed = (input, answers);
    }
    let (status, stderr) = exit(child);
    assert_eq!(status.code(), Some(0), "{stderr}");
    assert!(!stderr.contains("key-of-the-agent"), "{stderr}");
    assert!(!stderr.contains('\u{1b}'), "{stderr:?}");
    let lines: Vec<_> = stderr.lines().collect();
    assert_eq!(lines.len(), 2, "{stderr}");
    assert!(
        lines[0].starts_with("! The server panicked at ")
            && lines[0].contains("test_faults/capture.rs:")
            && lines[0].contains(": the key [redacted]"),
        "{stderr}"
    );
    assert!(lines[1].starts_with("! a tool call failed"), "{stderr}");
}
