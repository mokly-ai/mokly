//! Recovery details keep complete, distinct paths under the normal terminal width.

use std::path::{Path, PathBuf};

use mokly_catalogue::error::CatalogueError;
use mokly_css::error::CssError;
use mokly_static::error::Error;

use crate::build::BuildError;
use crate::build_output::failure;
use crate::output::{Mode, Style};
use crate::redaction::{Message, Redactor};

use super::{build, path, retained_publication};

#[test]
fn retained_publication_keeps_plain_bytes_and_full_rich_paths() {
    let path = format!("/private/{}/site", "long-path-".repeat(20));
    let shown = Redactor::default().redact(&Message::new().input(&path));
    for color in [false, true] {
        let mut style = Style {
            mode: Mode::Plain,
            color,
            ascii: true,
            columns: 24,
        };
        assert_eq!(
            retained_publication(&style, &shown, &Redactor::default()),
            format!(
                "[mokly/warning] Publication completed. The local build remains at {path}. Remove it when you no longer need it.\n"
            )
        );
        style.mode = Mode::Rich;
        let output = retained_publication(&style, &shown, &Redactor::default());
        assert_eq!(
            output.lines().nth(1),
            Some(format!("  Recovery path: {path}").as_str())
        );
        assert!(output.starts_with(if color { "  \x1b[33m!\x1b[0m " } else { "  ! " }));
        assert!(output.lines().next().unwrap().ends_with('…'));
    }
}

fn root() -> PathBuf {
    PathBuf::from(if cfg!(windows) { "C:\\repo" } else { "/repo" })
}

#[test]
fn nested_recovery_keeps_each_full_path_once_after_both_causes() {
    let cwd = root();
    let reservation = cwd.join("long-reservation-".repeat(8));
    let backup = reservation.join("backup");
    let error = BuildError::Cleanup {
        primary: Box::new(BuildError::Static {
            source: Error::Recovery {
                primary: Box::new(Error::Cancelled),
                cleanup: Box::new(Error::Unexpected {
                    path: backup.clone(),
                }),
                path: backup.clone(),
            },
        }),
        cleanup: Box::new(Error::Reserved {
            path: reservation.clone(),
        }),
        path: reservation.clone(),
    };
    for mode in [Mode::Plain, Mode::Rich] {
        let style = Style {
            mode,
            color: false,
            ascii: true,
            columns: 80,
        };
        let redactor = Redactor::default();
        let text = failure(&style, &error, &redactor, &cwd);
        assert!(!text.contains("Inspect retained recovery path"));
        let lines: Vec<_> = text
            .lines()
            .filter(|line| line.starts_with("  Recovery path:"))
            .collect();
        assert_eq!(
            lines,
            [
                format!(
                    "  Recovery path: {}",
                    backup.strip_prefix(&cwd).unwrap().display()
                ),
                format!(
                    "  Recovery path: {}",
                    reservation.strip_prefix(&cwd).unwrap().display()
                ),
            ]
        );
        assert!(
            lines
                .iter()
                .all(|line| line.len() > 80 && !line.contains('…'))
        );
        assert!(text.find("build cancelled").unwrap() < text.find("Recovery failed").unwrap());
        assert!(text.find("Recovery failed").unwrap() < text.find("Recovery path:").unwrap());
    }
}

#[test]
fn a_secret_across_a_recovery_path_is_hidden_on_its_line() {
    let reserved = |path: &str| Error::Reserved { path: path.into() };
    let output = |source| BuildError::Static { source };
    let retained = |primary: Error, path: &str| Error::Recovery {
        primary: Box::new(primary),
        cleanup: Box::new(Error::Cancelled),
        path: path.into(),
    };
    let cases = [
        (
            "a secret that starts before the path",
            output(reserved("/tmp/ken")),
            "[mokly-cli/build] [mokly-static] Output is reserved at /tmp/ken",
            "  Recovery path: [redacted]\n",
        ),
        (
            "a secret that ends after the path",
            output(reserved("/tmp/ken")),
            "ken. Confirm no writer",
            "  Recovery path: /tmp/[redacted]\n",
        ),
        (
            "a secret that ends after a quoted path",
            output(reserved("/tmp/a\u{85}ken")),
            "ken. Confirm no writer",
            "  Recovery path: /./$'tmp/a\\xC2\\x85[redacted]\n",
        ),
        (
            "a secret across the directory that the line leaves out",
            output(reserved("/repo/ken")),
            "at /repo/ken",
            "  Recovery path: [redacted]\n",
        ),
        (
            "a secret at the second place of the path",
            output(retained(reserved("/tmp/ken"), "/tmp/ken")),
            "recovery path /tmp/ken.",
            "  Recovery path: [redacted]\n",
        ),
        (
            "a secret across the path of the second failure",
            BuildError::Shutdown {
                primary: Box::new(output(reserved("/tmp/to"))),
                shutdown: Box::new(output(reserved("/tmp/ken"))),
            },
            "reserved at /tmp/ken",
            "  Recovery path: /tmp/to\n  Recovery path: [redacted]\n",
        ),
        (
            "a secret in another cause that names the path",
            BuildError::Cleanup {
                primary: Box::new(BuildError::Cancelled),
                cleanup: Box::new(Error::Unexpected {
                    path: "/tmp/ken/file".into(),
                }),
                path: "/tmp/ken".into(),
            },
            "entry at /tmp/ken/file",
            "  Recovery path: [redacted]\n",
        ),
        (
            "a secret of Mokly's words only",
            output(reserved("/tmp/ken")),
            " [mokly-cli/build] ",
            "  Recovery path: /tmp/ken\n",
        ),
    ];
    for (case, error, secret, expected) in cases {
        let redactor = Redactor::default().with_secret(Some(secret));
        let text = build(&error, Path::new("/repo"), &redactor);
        assert_eq!(text, expected, "{case}");
    }
}

#[test]
fn path_display_keeps_outside_paths_absolute_and_escapes_before_printing() {
    let cwd = root();
    let inside = cwd.join("site");
    let outside = cwd.with_file_name("repo-other").join("site");
    let redactor = Redactor::collect(&[], Some("secret"));
    assert_eq!(path(&inside, &cwd, &redactor), "site");
    assert_eq!(path(&cwd, &cwd, &redactor), ".");
    let whole = Redactor::default().with_secret(inside.to_str());
    assert_eq!(path(&inside, &cwd, &whole), "[redacted]");
    assert_eq!(
        path(&outside, &cwd, &redactor),
        outside.to_string_lossy().as_ref()
    );
    assert_eq!(
        path(&cwd.join("secret\nname"), &cwd, &redactor),
        "./$'[redacted]\\x0Aname'"
    );
    let control = Redactor::collect(&[], Some("to\tken"));
    assert_eq!(
        path(&cwd.join("to\tken/site"), &cwd, &control),
        "./$'[redacted]/site'"
    );
}

#[test]
fn a_secret_that_spans_the_crate_tag_of_a_catalogue_diagnostic_is_hidden_beside_a_shutdown() {
    let source = CssError::RootRoute {
        path: "my cards/a.tsx".into(),
    };
    let error = BuildError::Shutdown {
        primary: Box::new(BuildError::Catalogue {
            source: CatalogueError::Runtime {
                source: source.diagnostic().unwrap(),
                cause: None,
            },
        }),
        shutdown: Box::new(BuildError::Viewer),
    };
    let style = Style {
        mode: Mode::Plain,
        color: false,
        ascii: true,
        columns: 80,
    };
    let words = "catalogue preparation failed: cannot deliver imported CSS for my cards/a.tsx: the module path";
    let output = failure(&style, &error, &Redactor::default(), &root());
    assert!(output.contains(words), "{output}");
    assert!(!output.contains("[mokly-"), "{output}");
    let secret = "css/build-invalid] cannot deliver imported CSS for my";
    let hidden = failure(
        &style,
        &error,
        &Redactor::collect(&[], Some(secret)),
        &root(),
    );
    assert!(!hidden.contains("my cards"), "{hidden}");
}
