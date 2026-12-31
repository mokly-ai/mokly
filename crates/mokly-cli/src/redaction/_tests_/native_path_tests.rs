//! A native path prints as itself or in a quoted form that gives it exactly,
//! and the redactor reads the same text of the path in both forms.

use std::ffi::OsString;
#[cfg(unix)]
use std::os::unix::ffi::OsStringExt;
#[cfg(windows)]
use std::os::windows::ffi::OsStringExt;
use std::path::Path;

use super::{Message, Separators};
use crate::redaction::Redactor;

/// The path of `start`, one unit that is not Unicode, and `end`.
#[cfg(unix)]
fn with_unit(start: &str, end: &str) -> OsString {
    OsString::from_vec([start.as_bytes(), b"\xff", end.as_bytes()].concat())
}

/// The path of `start`, one unit that is not Unicode, and `end`.
#[cfg(windows)]
fn with_unit(start: &str, end: &str) -> OsString {
    let units = start.encode_utf16().chain([0xd800]);
    OsString::from_wide(&units.chain(end.encode_utf16()).collect::<Vec<_>>())
}

/// The quoted text of the unit of [`with_unit`].
const UNIT: &str = if cfg!(windows) { "\\u{d800}" } else { "\\xFF" };

fn printed(path: &Path, separators: Separators, redactor: &Redactor) -> String {
    let message = Message::new().native_path(path, separators);
    redactor.redact(&message).as_str().to_owned()
}

#[test]
fn two_paths_never_print_the_same_text() {
    let unit = |start: &str, end: &str| with_unit(start, end);
    let cases = [
        ("site-\u{fffd}".into(), "site-\u{fffd}".to_owned()),
        (unit("site-", ""), format!("./$'site-{UNIT}'")),
        (format!("$'site-{UNIT}'").into(), format!("$'site-{UNIT}'")),
        (unit("$'site-", "'"), format!("./$'$\\'site-{UNIT}\\''")),
        (
            unit(&format!("x{UNIT}-"), ""),
            format!("./$'x\\{UNIT}-{UNIT}'"),
        ),
        ("a b\"c".into(), "a b\"c".to_owned()),
        ("a\\u000ab".into(), "a\\u000ab".to_owned()),
        ("a\nb".into(), "./$'a\\x0Ab'".to_owned()),
        ("a\u{85}é".into(), "./$'a\\xC2\\x85é'".to_owned()),
        ("/tmp/site".into(), "/tmp/site".to_owned()),
        (unit("/tmp/", "/site"), format!("/./$'tmp/{UNIT}/site'")),
    ];
    for (path, expected) in cases {
        let text = printed(Path::new(&path), Separators::Native, &Redactor::default());
        assert_eq!(text, expected, "{path:?}");
    }
}

#[cfg(unix)]
#[test]
fn units_beside_each_other_print_each_byte() {
    let path = OsString::from_vec(b"\xff\xfe\xe2\x82-\xf0\x9f\x98".to_vec());
    assert_eq!(
        printed(Path::new(&path), Separators::Slash, &Redactor::default()),
        "./$'\\xFF\\xFE\\xE2\\x82-\\xF0\\x9F\\x98'"
    );
}

#[cfg(windows)]
#[test]
fn units_beside_each_other_print_each_surrogate() {
    let path = OsString::from_wide(&[0xdc00, 0xd800, 0x2d, 0xdbff]);
    assert_eq!(
        printed(Path::new(&path), Separators::Slash, &Redactor::default()),
        "./$'\\u{dc00}\\u{d800}-\\u{dbff}'"
    );
}

#[cfg(windows)]
#[test]
fn a_quoted_path_keeps_its_drive_and_its_separators() {
    let path = with_unit("C:\\a\\", "\\site");
    for (separators, expected) in [
        (Separators::Native, "C:\\./$'a\\\\\\u{d800}\\\\site'"),
        (Separators::Slash, "C:/./$'a/\\u{d800}/site'"),
    ] {
        let text = printed(Path::new(&path), separators, &Redactor::default());
        assert_eq!(text, expected, "{separators:?}");
    }
}

#[cfg(windows)]
#[test]
fn a_share_name_that_is_not_plain_text_prints_between_the_marks() {
    let cases = [
        (
            OsString::from("\\\\server\\team\u{85}\\site"),
            "./$'\\\\\\\\server\\\\team\\xC2\\x85\\\\site'",
        ),
        (
            with_unit("\\\\server\\team", "\\site"),
            "./$'\\\\\\\\server\\\\team\\u{d800}\\\\site'",
        ),
        (
            with_unit("\\\\server\\team\\", ""),
            "\\\\server\\team\\./$'\\u{d800}'",
        ),
    ];
    for (path, expected) in cases {
        let text = printed(Path::new(&path), Separators::Native, &Redactor::default());
        assert_eq!(text, expected, "{path:?}");
    }
}

#[test]
fn a_secret_in_a_quoted_path_is_hidden() {
    let path = with_unit("/tmp/to\tken-", "-end");
    let cases = [
        (
            "a secret with a control character",
            "to\tken".to_owned(),
            format!("/./$'tmp/[redacted]-{UNIT}-end'"),
        ),
        (
            "a secret across the mark",
            "/tmp/to".to_owned(),
            format!("[redacted]\\x09ken-{UNIT}-end'"),
        ),
        (
            "a secret whose other bytes became U+FFFD",
            "ken-\u{fffd}-e".to_owned(),
            "/./$'tmp/to\\x09[redacted]nd'".to_owned(),
        ),
        (
            "a secret that spells the unit as it prints",
            format!("ken-{UNIT}-e"),
            "/./$'tmp/to\\x09[redacted]nd'".to_owned(),
        ),
        (
            "a secret of the mark only",
            "./$'".to_owned(),
            format!("/./$'tmp/to\\x09ken-{UNIT}-end'"),
        ),
    ];
    for (case, secret, expected) in cases {
        let redactor = Redactor::default().with_secret(Some(&secret));
        let text = printed(Path::new(&path), Separators::Native, &redactor);
        assert_eq!(text, expected, "{case}");
    }
}
