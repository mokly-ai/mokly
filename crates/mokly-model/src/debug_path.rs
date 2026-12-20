//! A native path in Rust's `Debug` form as parts of a message text. Each run
//! of the path that is valid Unicode stays raw, so a reader that hides
//! secrets matches the run itself, also beside a unit that is not valid.

#[cfg(unix)]
use std::os::unix::ffi::OsStrExt;
#[cfg(windows)]
use std::os::windows::ffi::OsStrExt;
use std::path::Path;

use crate::escaped_input::Escape;
use crate::fixed;
use crate::message_text::MessageText;

impl MessageText {
    /// Add a path in Rust's `Debug` form, between fixed quotes. Each run of
    /// the path that is valid Unicode is an escaped value in the `Debug` form.
    /// Each other unit is input as the standard library writes it: a byte
    /// that is not UTF-8 as `\xFF` on Unix, and an unpaired surrogate as
    /// `\u{d800}` on Windows. When these parts do not give the `Debug` text
    /// of the path, such as after a change of the standard library, the path
    /// is one input part with its `Debug` text, so its bytes stay the same.
    pub fn debug_path(self, path: &Path) -> Self {
        let debug = format!("{path:?}");
        let parts = units(path);
        if debug == format!("\"{}\"", parts.joined()) {
            self.fixed(fixed!("\"")).append(parts).fixed(fixed!("\""))
        } else {
            self.input(debug)
        }
    }
}

/// The runs and units of a path on Unix: each run of valid UTF-8 in the
/// `Debug` form, and each other byte as `\x` and two uppercase hex digits.
#[cfg(unix)]
fn units(path: &Path) -> MessageText {
    let mut parts = MessageText::new();
    for chunk in path.as_os_str().as_bytes().utf8_chunks() {
        if !chunk.valid().is_empty() {
            parts.push_escaped_input(chunk.valid(), Escape::Debug);
        }
        if !chunk.invalid().is_empty() {
            let bytes: String = chunk
                .invalid()
                .iter()
                .map(|byte| format!("\\x{byte:02X}"))
                .collect();
            parts.push_input(bytes);
        }
    }
    parts
}

/// The runs and units of a path on Windows: each run of valid UTF-16 in the
/// `Debug` form, and each unpaired surrogate as `\u{` and its lowercase hex
/// digits and `}`.
#[cfg(windows)]
fn units(path: &Path) -> MessageText {
    let mut parts = MessageText::new();
    let mut run = String::new();
    for unit in char::decode_utf16(path.as_os_str().encode_wide()) {
        match unit {
            Ok(character) => run.push(character),
            Err(error) => {
                if !run.is_empty() {
                    parts.push_escaped_input(&run, Escape::Debug);
                    run.clear();
                }
                parts.push_input(format!("\\u{{{:x}}}", error.unpaired_surrogate()));
            }
        }
    }
    if !run.is_empty() {
        parts.push_escaped_input(run, Escape::Debug);
    }
    parts
}

/// The runs of a path on another platform: the whole path in the `Debug`
/// form when it is valid Unicode. Otherwise no part, so the path keeps its
/// `Debug` text.
#[cfg(not(any(unix, windows)))]
fn units(path: &Path) -> MessageText {
    match path.to_str() {
        Some(value) => MessageText::new().escaped_input(value, Escape::Debug),
        None => MessageText::new(),
    }
}
