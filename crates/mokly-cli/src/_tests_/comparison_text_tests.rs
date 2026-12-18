//! A comparison error or a pairing diagnostic that `mokly-compare` writes
//! keeps Mokly's words when a short secret also occurs in them, and the secret
//! in each value stays hidden.

use std::sync::Arc;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::error::Error;
use mokly_compare::move_types::{MoveDetector, MoveEvidence};
use mokly_compare::moves::Detector;
use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::{
    CatalogueModel, EntryContent, EntryMetadata, ModelEntry, SourceLocation,
};
use mokly_model::review::ReviewResultV8;
use mokly_model::snapshot::CatalogueChangeSnapshotV4;
use unimock::Unimock;

use crate::build::{BuildChanges, BuildError};
use crate::build_output::failure_diagnostics;
use crate::output::{Mode, Style};
use crate::redaction::Redactor;
use crate::{changes_diagnostics, changes_output};

const PLAIN: Style = Style {
    mode: Mode::Plain,
    color: false,
    ascii: false,
    columns: 80,
};

/// The redactor of the secret `e`, which occurs in Mokly's words and in each
/// value of these texts.
fn secret() -> Redactor {
    Redactor::collect(&[], Some("e"))
}

/// A catalogue of one page entry at `path`, which can declare `movedFrom`.
fn catalogue(path: &str, moved_from: Option<&str>) -> CatalogueModel {
    CatalogueModel {
        entries: vec![ModelEntry {
            metadata: EntryMetadata {
                path: path.into(),
                title: path.into(),
                description: String::new(),
                tags: Vec::new(),
                related_docs: Vec::new(),
                moved_from: moved_from.map(Into::into),
                moved_from_source: None,
                variant_of: None,
                is_index: false,
                root_index: 0,
                source: SourceLocation {
                    path: format!("specs/{path}.page.html"),
                    line: 1,
                    column: 1,
                    export: None,
                },
            },
            content: EntryContent::Page,
        }],
        folders: Vec::new(),
        sources: Vec::new(),
        color_schemes: vec![ColorScheme::Light],
    }
}

#[test]
fn short_secret_leaves_the_words_of_a_comparison_error_unchanged() {
    let failure = BuildError::Comparison {
        base_ref: "main".into(),
        source: Box::new(Error::LocalOutside {
            path: "../shared".into(),
        }),
        warnings: Vec::new(),
    };
    assert_eq!(
        failure_diagnostics(&PLAIN, &failure, &secret()),
        "[mokly/review-invalid] comparison against base ref \"main\" failed: [mokly-compare/dependencies] local package is outside the repository: \"../shar[redacted]d\"\n"
    );
    let base = Error::Base {
        commit: "a".repeat(40),
        scripts_off: false,
        source: Box::new(Error::Git {
            source: mokly_git::error::Error::Conversion {
                path: "logo.png".into(),
                source: Box::new(mokly_git::error::Error::CheckoutFailed { stderr: Vec::new() }),
            },
        }),
    };
    let Some(changes) = changes_diagnostics::unavailable(&base, "main") else {
        panic!("a base resource that did not convert must make Changes unavailable");
    };
    assert_eq!(
        changes_output::diagnostics(&PLAIN, &changes, &secret()),
        format!(
            "base {}: [mokly/build-invalid] [mokly-compare/git] [mokly-git/ch[redacted]ckout] logo.png: [mokly-git/ch[redacted]ckout] ch[redacted]ckout filt[redacted]r fail[redacted]d\n",
            "a".repeat(40)
        )
    );
}

#[test]
fn a_secret_with_a_control_character_is_hidden_in_each_quoted_value() {
    let redactor = Redactor::collect(&[], Some("a\ti"));
    for (case, base_ref, source, expected) in [
        (
            "a base ref and a local package path",
            "ma\tin",
            Error::LocalOutside {
                path: "../da\tig".into(),
            },
            "[mokly/review-invalid] comparison against base ref \"m[redacted]n\" failed: [mokly-compare/dependencies] local package is outside the repository: \"../d[redacted]g\"\n",
        ),
        (
            "an unsafe cache path",
            "main",
            Error::UnsafeCache {
                path: "/da\tig".into(),
            },
            "[mokly/review-invalid] comparison against base ref \"main\" failed: [mokly-compare/cache] unsafe cache path \"/d[redacted]g\"\n",
        ),
    ] {
        let failure = BuildError::Comparison {
            base_ref: base_ref.into(),
            source: Box::new(source),
            warnings: Vec::new(),
        };
        assert_eq!(
            failure_diagnostics(&PLAIN, &failure, &redactor),
            expected,
            "{case}"
        );
    }
}

#[test]
fn short_secret_leaves_the_words_of_a_pairing_diagnostic_unchanged() {
    let before = catalogue("old", None);
    let after = catalogue("new", Some("absent"));
    let evidence: &dyn MoveEvidence = &Unimock::new(());
    let pairing = Detector.pair(&before, &after, evidence).unwrap();
    let changes = BuildChanges::Ready(Arc::new(ComparisonResult {
        resource_work: Default::default(),
        affected_lookups: 0,
        warnings: vec![],
        review: ReviewResultV8 {
            schema_version: 8,
            base_commit: "a".repeat(40),
            entries: vec![],
            affected: vec![],
            diagnostics: vec![],
        },
        snapshot: CatalogueChangeSnapshotV4 {
            schema_version: 4,
            base_ref: "main".into(),
            base_commit: "a".repeat(40),
            changed_entries: vec![],
            moved_entries: vec![],
            removed_entries: vec![],
        },
        entries: vec![],
        pairing,
        counts: Default::default(),
        before: Arc::new(Unimock::new(())),
        after: Arc::new(Unimock::new(())),
    }));
    assert_eq!(
        changes_output::summary_with_duration(&PLAIN, &changes, &secret(), None),
        "n[redacted]w: movedFrom abs[redacted]nt matched no removed base entry of kind page\n"
    );
}
