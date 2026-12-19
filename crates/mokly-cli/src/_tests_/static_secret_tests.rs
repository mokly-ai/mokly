//! A short secret hides only the values of a static failure, so Mokly's words
//! print unchanged, and each path keeps its bytes. A secret matches each value
//! before the value prints escaped, and before the line leaves out tag text,
//! the leading crate tag included.

use std::path::PathBuf;

use mokly_model::detail_encoding::EncodeError;
use mokly_model::fixed;
use mokly_static::error::{Error, InternalError};

use crate::build::BuildError;
use crate::build_output::failure_diagnostics;
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

/// The plain failure lines of a static output failure, with the secret `e`.
fn secret_lines(source: Error) -> SafeText {
    lines_with_secret(source, "e")
}

/// The plain failure lines of a static output failure, with the secret.
fn lines_with_secret(source: Error, secret: &str) -> SafeText {
    let style = Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 80,
    };
    failure_diagnostics(
        &style,
        &BuildError::Static { source },
        &Redactor::collect(&[], Some(secret)),
    )
}

#[test]
fn secret_with_a_control_character_is_hidden_in_an_entry_and_a_portable_path() {
    let cases = [
        (
            "an entry",
            Error::Unowned {
                path: "/repo/site".into(),
                entries: vec!["docs/to\tken.html".into()],
            },
            "to\tken",
            "[mokly/export-invalid] Output is not owned by Mokly: /repo/site.\n  - docs/[redacted].html\n",
        ),
        (
            "a portable path",
            Error::Portable {
                path: "a\"b/to\tken\n".into(),
            },
            "to\tken",
            "[mokly/export-invalid] The output path \"a\\\"b/[redacted]\\n\" is not portable. Rename that file or folder, then build again.\n",
        ),
        (
            "a portable path and a secret that hold crate tag text",
            Error::Portable {
                path: "a/to[mokly-x] \tken".into(),
            },
            "to[mokly-x] \tken",
            "[mokly/export-invalid] The output path \"a/[redacted]\" is not portable. Rename that file or folder, then build again.\n",
        ),
    ];
    for (case, source, secret, expected) in cases {
        assert_eq!(lines_with_secret(source, secret), expected, "{case}");
    }
}

#[test]
fn short_secret_leaves_the_words_of_a_static_output_error_unchanged() {
    let cases = [
        (
            Error::Collision {
                path: "site/Theme.css".into(),
                other: "site/theme.css".into(),
            },
            "[mokly/export-invalid] Output paths collide: sit[redacted]/Th[redacted]m[redacted].css and sit[redacted]/th[redacted]m[redacted].css.\n",
        ),
        (
            Error::ModuleSyntax {
                path: "mokly-viewer/client/shell.js".into(),
                line: 2,
                column: 7,
            },
            "[mokly/server-failed] Could not read module references: mokly-vi[redacted]w[redacted]r/cli[redacted]nt/sh[redacted]ll.js:2:7. Build or reinstall the matching @mokly/viewer package and retry.\n",
        ),
        (
            Error::FamilyTooLarge {
                source: EncodeError::TooLarge {
                    path: "home".into(),
                },
            },
            "[mokly/export-invalid] Family \"hom[redacted]\" exceeds the 64 MiB detail file limit. Move variants to another entry, or pass less nested data.\n",
        ),
        (
            Error::Internal(InternalError::Detail {
                source: EncodeError::Placement {
                    path: "home".into(),
                    reason: fixed!("family has no revision"),
                },
            }),
            "[mokly/export-invalid] cannot encode detail: Cannot encode detail \"hom[redacted]\": family has no revision.\n",
        ),
    ];
    for (source, expected) in cases {
        assert_eq!(secret_lines(source), expected);
    }
}

#[test]
fn static_output_lines_keep_each_path_escaped_with_its_tag() {
    let path = || PathBuf::from("/srv/[mokly-x] new\nsite");
    let shown = "/srv/[mokly-x] n[redacted]w\\u000asit[redacted]";
    let cases = [
        (
            Error::Destination { path: path() },
            format!("Unsafe output directory: {shown}."),
        ),
        (
            Error::Ownership { path: path() },
            format!("Invalid export ownership inventory: {shown}."),
        ),
        (
            Error::Unexpected { path: path() },
            format!("Unexpected or unsafe output entry at {shown}."),
        ),
        (
            Error::Replaced { path: path() },
            format!(
                "Output changed during the build: {shown}. Retry after checking the directory."
            ),
        ),
        (
            Error::InputsChanged { path: path() },
            format!("Inputs changed during the build: {shown}. Build again."),
        ),
        (
            Error::Unowned {
                path: path(),
                entries: vec!["a".into()],
            },
            format!("Output is not owned by Mokly: {shown}.\n  - a"),
        ),
        (
            Error::UnexpectedEntries {
                path: path(),
                entries: vec!["a".into()],
            },
            format!("Unexpected output entries in {shown}.\n  - a"),
        ),
    ];
    for (source, expected) in cases {
        assert_eq!(
            secret_lines(source),
            format!("[mokly/export-invalid] {expected}\n")
        );
    }
}

#[test]
fn a_secret_across_the_leading_tag_is_hidden_where_it_reaches_the_path() {
    let cases = [
        (
            "a secret that starts in the tag",
            "static] Unsafe output directory: /sr",
            "[mokly/export-invalid] [redacted]v/site.\n",
        ),
        (
            "a secret that the tag splits",
            "invalid] Unsafe output directory: /sr",
            "[mokly/export-[redacted]v/site.\n",
        ),
    ];
    for (case, secret, expected) in cases {
        let source = Error::Destination {
            path: "/srv/site".into(),
        };
        assert_eq!(lines_with_secret(source, secret), expected, "{case}");
    }
}
