//! Each error that plain mode prints becomes one build state record with its code and
//! its redacted text, line feeds inside the error included.

use mokly_catalogue::diagnostic::{self, Issue};
use mokly_catalogue::error::CatalogueError;
use mokly_model::build_state::BuildDiagnostic;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::build::BuildError;
use crate::build_output::failure_blocks;
use crate::error_blocks::{plain, records};
use crate::redaction::Redactor;

fn record(code: &str, text: &str) -> BuildDiagnostic {
    BuildDiagnostic {
        code: code.into(),
        text: text.into(),
    }
}

#[test]
fn each_printed_error_becomes_one_record_with_its_code_and_plain_text() {
    let redactor = Redactor::collect(&[], Some("secret-token"));
    let issues = BuildError::Catalogue {
        source: CatalogueError::Invalid {
            issues: vec![
                Issue::new(
                    diagnostic::Code::ConfigInvalid,
                    MessageText::from(fixed!("invalid source ")).input("bad"),
                ),
                Issue::new(
                    diagnostic::Code::InvalidPath,
                    MessageText::from(fixed!("reads ")).input("secret-token"),
                ),
            ],
            warnings: Vec::new(),
        },
    };
    assert_eq!(
        records(failure_blocks(&plain(), &issues, &redactor)),
        [
            record(
                "build-invalid",
                "[mokly/build-invalid] [mokly/config-invalid] invalid source bad"
            ),
            record(
                "build-invalid",
                "[mokly/build-invalid] [mokly/invalid-path] reads [redacted]"
            ),
        ]
    );
    let shutdown = BuildError::Shutdown {
        primary: Box::new(BuildError::Viewer),
        shutdown: Box::new(BuildError::Cancelled),
    };
    assert_eq!(
        records(failure_blocks(&plain(), &shutdown, &redactor)),
        [record(
            "server-failed",
            "[mokly/server-failed] Build or reinstall the matching @mokly/viewer package.\nRender shutdown failed: build cancelled"
        )]
    );
}
