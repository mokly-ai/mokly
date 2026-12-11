//! The reason of the MCP warning keeps its fixed causes for a short code and
//! redacts the error of the operating system.

use std::io;

use crate::redaction::Redactor;

use super::McpFileError;

#[test]
fn mcp_reasons_keep_fixed_causes_and_redact_system_errors_for_a_short_code() {
    let redactor = Redactor::default().with_secret(Some("e"));
    let write = McpFileError::Write {
        source: io::Error::other("device busy"),
    };
    for (error, expected) in [
        (
            McpFileError::Executable,
            "the Mokly executable path is not Unicode",
        ),
        (
            McpFileError::Directory,
            "the MCP file has no parent directory",
        ),
        (write, "d[redacted]vic[redacted] busy"),
    ] {
        assert_eq!(redactor.redact(&error.reason()), expected, "{error:?}");
    }
}
