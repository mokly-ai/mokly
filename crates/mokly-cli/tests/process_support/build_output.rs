//! Assertions for the plain and rich output of a successful build.

use std::fs;
use std::path::Path;
use std::process::Output;

use mokly_model::output::ownership::Ownership;

use super::progress::{RENDERING, masked_stdout};

/// Check the phase lines and deployment result for the requested output mode.
pub(super) fn assert_successful_build(root: &Path, mode: &str, output: Output) {
    assert_eq!(
        output.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(output.stderr.is_empty());
    if mode == "plain" {
        let files = fs::read_to_string(root.join("mokly-static/.mokly-export-artifact")).unwrap();
        let files = Ownership::parse(files.as_bytes()).unwrap().files.len() + 1;
        assert_eq!(
            masked_stdout(&output.stdout),
            format!(
                "{RENDERING}Rendering catalogue (<duration>)\nWriting static output…\n\
                 Built Mokly to mokly-static ({files} files).\n\
                 Deploy this directory at your site's root with your hosting provider.\n"
            )
        );
    } else {
        let text = String::from_utf8(output.stdout).unwrap();
        assert!(text.contains("Built Mokly to mokly-static"));
        assert!(text.contains("Deploy this directory at your site's root"));
        assert!(text.contains("Rendering catalogue"));
    }
}
