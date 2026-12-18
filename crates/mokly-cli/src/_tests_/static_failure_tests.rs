//! New static failure arms and combined recovery have exact plain and rich
//! output. A short secret hides only the values of a static failure, so
//! Mokly's words print unchanged, and each path keeps its bytes. A secret
//! matches each value before the value prints escaped.

use std::path::{Path, PathBuf};

use mokly_model::detail_encoding::EncodeError;
use mokly_model::fixed;
use mokly_static::error::{Error, InternalError};
use mokly_static::frame_probe_error::FrameProbeFailure;

use crate::build::BuildError;
use crate::build_output::{failure, failure_diagnostics};
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

#[test]
fn static_errors_show_safe_paths_bounded_entries_and_each_cause_once() {
    let samples = [
        BuildError::Viewer,
        BuildError::Static {
            source: Error::ModuleEncoding {
                path: "mokly-viewer/client/shell.js".into(),
            },
        },
        BuildError::Static {
            source: Error::ModuleSyntax {
                path: "mokly-viewer/client/shell.js".into(),
                line: 2,
                column: 7,
            },
        },
        BuildError::Static {
            source: Error::ModuleReference {
                path: "mokly-viewer/client/shell.js".into(),
                request: "./missing.js".into(),
            },
        },
        BuildError::Git {
            base: "main".into(),
            source: mokly_git::error::Error::NoMergeBase,
        },
        BuildError::Interrupted {
            source: Box::new(BuildError::Viewer),
        },
        BuildError::Static {
            source: Error::Empty,
        },
        BuildError::Static {
            source: Error::FrameProbe {
                route: "home/index.html".into(),
                reason: FrameProbeFailure::Reserved {
                    attribute: fixed!("data-mokly-frame-probe-link"),
                },
            },
        },
        BuildError::Static {
            source: Error::FamilyTooLarge {
                source: EncodeError::TooLarge {
                    path: "home".into(),
                },
            },
        },
        BuildError::Static {
            source: Error::Ownership {
                path: PathBuf::from("C:\\site"),
            },
        },
        BuildError::Static {
            source: Error::Unowned {
                path: "/repo/site".into(),
                entries: vec!["z".into(), "a".into()],
            },
        },
        BuildError::Static {
            source: Error::UnexpectedEntries {
                path: "/repo/site".into(),
                entries: (0..23)
                    .rev()
                    .map(|index| format!("file-{index:02}"))
                    .collect(),
            },
        },
        BuildError::Static {
            source: Error::Recovery {
                primary: Box::new(Error::Cancelled),
                cleanup: Box::new(Error::Internal(InternalError::Rename {
                    source: mokly_platform::error::Error::DestinationExists {
                        path: "/repo/site".into(),
                    },
                })),
                path: "/kept/backup".into(),
            },
        },
        BuildError::Static {
            source: Error::Installed {
                source: Box::new(Error::Unexpected {
                    path: "/kept/backup/new".into(),
                }),
                path: "/kept/backup".into(),
            },
        },
        BuildError::Shutdown {
            primary: Box::new(BuildError::Cancelled),
            shutdown: Box::new(BuildError::Viewer),
        },
        BuildError::Cleanup {
            primary: Box::new(BuildError::Cancelled),
            cleanup: Box::new(Error::Unexpected {
                path: "/kept/secret".into(),
            }),
            path: "/kept/secret".into(),
        },
    ];
    let redactor = Redactor::collect(&[], Some("secret"));
    let mut outputs = Vec::new();
    for mode in [Mode::Plain, Mode::Rich] {
        let style = Style {
            mode,
            color: false,
            ascii: true,
            columns: 200,
        };
        for sample in &samples {
            outputs.push(failure(&style, sample, &redactor, Path::new("/repo")).to_string());
        }
    }
    let output = outputs.join("\n");
    assert!(!output.contains("[mokly-static"));
    assert!(!output.contains("[mokly-cli"));
    assert!(!output.contains("[mokly-platform"));
    assert!(!output.contains("secret"));
    assert!(!output.contains("file-22"));
    insta::assert_snapshot!(output);
}

#[test]
fn shutdown_uses_one_block_and_retains_the_primary_error_category() {
    let error = BuildError::Shutdown {
        primary: Box::new(BuildError::Git {
            base: "main".into(),
            source: mokly_git::error::Error::NoMergeBase,
        }),
        shutdown: Box::new(BuildError::Viewer),
    };
    for mode in [Mode::Plain, Mode::Rich] {
        let style = Style {
            mode,
            color: false,
            ascii: true,
            columns: 200,
        };
        let text = failure(&style, &error, &Redactor::default(), Path::new("/repo"));
        assert_eq!(text.matches("[mokly/git-failed]").count(), 1);
        assert!(!text.contains("[mokly/build-invalid]"));
        assert!(text.contains("Render shutdown failed"));
        assert!(!text.contains("\"main\""));
    }
}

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
            "[mokly/export-invalid] Output is not owned by Mokly: /repo/site.\n  - docs/[redacted].html\n",
        ),
        (
            "a portable path",
            Error::Portable {
                path: "a\"b/to\tken\n".into(),
            },
            "[mokly/export-invalid] The output path \"a\\\"b/[redacted]\\n\" is not portable. Rename that file or folder, then build again.\n",
        ),
    ];
    for (case, source, expected) in cases {
        assert_eq!(lines_with_secret(source, "to\tken"), expected, "{case}");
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
