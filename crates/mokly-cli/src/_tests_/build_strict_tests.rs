//! Strict mode excludes base dependencies and live fallback from the count.

use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::message_text::MessageText;
use mokly_model::review::ReviewResultV8;
use mokly_model::snapshot::CatalogueChangeSnapshotV4;
use unimock::Unimock;

use crate::build::{BuildChanges, BuildError, BuildSummary, CatalogueBuild};
use crate::build_attempt::BuildAttempt;
use crate::build_output::failure;
use crate::build_prepare::PreparedHead;
use crate::cancellation::BuildCancellation;
use crate::output::{Mode, Style};
use crate::redaction::Redactor;

use super::build_tests::{config, options};

fn configuration_warning(code: &'static str, message: &str) -> Warning {
    Warning {
        code,
        subject: WarningSubject::Configuration("mokly.config.json".into()),
        message: MessageText::new().input(message),
    }
}

/// A completed comparison that retains these base preparation warnings.
fn ready(warnings: Vec<Warning>) -> ComparisonResult {
    ComparisonResult {
        resource_work: Default::default(),
        affected_lookups: 0,
        affected_complete: true,
        warnings,
        review: ReviewResultV8 {
            schema_version: 8,
            base_commit: "a".repeat(40),
            entries: vec![],
            affected: vec![],
            diagnostics: vec![],
        },
        snapshot: CatalogueChangeSnapshotV4 {
            schema_version: 4,
            base_ref: "base".into(),
            base_commit: "a".repeat(40),
            changed_entries: vec![],
            moved_entries: vec![],
            removed_entries: vec![],
        },
        entries: vec![],
        pairing: Default::default(),
        counts: Default::default(),
        before: Arc::new(Unimock::new(())),
        after: Arc::new(Unimock::new(())),
    }
}

/// Settle a strict build whose pass has returned head and comparison warnings.
fn strict_build(head: Vec<Warning>, base: Vec<Warning>) -> Result<BuildSummary, BuildError> {
    let service = CatalogueBuild {
        inputs: None,
        cancellation: Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
        config: Arc::new(Unimock::new(())),
        catalogue: Arc::new(Unimock::new(())),
        graphs: Arc::new(Unimock::new(())),
        changes: Arc::new(Unimock::new(())),
    };
    let generation = Arc::new(Unimock::new(()));
    let prepared = PreparedHead {
        config: config(),
        generation: generation.clone(),
        counts: Default::default(),
        live: None,
    };
    let mut warnings = head;
    let mut options = options();
    options.no_changes = false;
    let changes =
        service.settle_changes(&prepared.config, &options, Ok(ready(base)), &mut warnings)?;
    BuildAttempt {
        outcome: Ok(prepared.complete(generation, 1, changes, None)),
        warnings,
    }
    .summary(true)
}

#[test]
fn a_strict_build_whose_only_warnings_are_base_dependencies_succeeds_and_keeps_them() {
    let notice = configuration_warning(
        "base-dependencies",
        "Base dependencies differ. HTML comparison uses working-tree dependencies.",
    );
    let summary = strict_build(Vec::new(), vec![notice.clone()]).unwrap();
    assert_eq!(summary.warnings, [notice]);
    assert!(matches!(summary.changes, BuildChanges::Ready(_)));
}

#[test]
fn a_strict_failure_keeps_every_warning_and_counts_all_but_base_dependencies() {
    let head = Warning {
        code: "html-unused-props",
        subject: WarningSubject::Entry("home".into()),
        message: MessageText::new().input("prop \"label\" is not read by the body"),
    };
    let base = vec![
        configuration_warning(
            "base-dependencies",
            "base dependencies could not be installed (installation failed); using working-tree dependencies",
        ),
        configuration_warning("base-conversion", "resource \"bad.png\" is unavailable"),
    ];
    let error = strict_build(vec![head], base).unwrap_err();
    assert_eq!(
        error.to_string(),
        "[mokly-cli/build] 2 build warning(s) with --strict"
    );
    let style = Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 200,
    };
    assert_eq!(
        failure(&style, &error, &Redactor::default(), Path::new("/repo")),
        "[mokly/build-invalid] 2 build warnings with --strict\n",
        "the attempt printed its warnings before the failure"
    );
    let BuildError::Strict { warnings } = error else {
        panic!("a counted warning must fail the strict build");
    };
    assert_eq!(warnings.len(), 3);
}
