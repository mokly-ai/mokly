//! A native path in Rust's `Debug` form as parts of a message text. Each run
//! of the path that is valid Unicode stays raw, so a reader that hides
//! secrets matches the run itself, also beside a unit that is not valid.

use std::path::Path;

use crate::escaped_input::Escape;
use crate::fixed;
use crate::message_text::MessageText;
use crate::native_path::{self, Piece};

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

/// The runs and units of a path: each run of valid Unicode in the `Debug`
/// form, and each other unit as the standard library writes it.
fn units(path: &Path) -> MessageText {
    let mut parts = MessageText::new();
    for piece in native_path::pieces(path) {
        match piece {
            Piece::Text(run) => parts.push_escaped_input(run, Escape::Debug),
            Piece::Unit(unit) => parts.push_input(unit),
        }
    }
    parts
}
