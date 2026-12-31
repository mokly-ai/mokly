//! A native path in a message. A path that is not plain text prints in a
//! quoted form that gives each of its bytes.

use std::path::{Component, Path, is_separator};

use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::native_path::{Piece, pieces};

use super::message::{Message, Part};

/// How a path prints its separators.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Separators {
    /// As the path holds them.
    Native,
    /// `/` in the place of each separator of the platform.
    Slash,
}

impl Message {
    /// Add a native path. A path that is valid Unicode without a control
    /// character prints as it is.
    ///
    /// Each other path prints exactly between `./$'` and `'`, after its root.
    /// A root that is not plain text, such as a share name with a control
    /// character, prints between the marks too.
    /// On Linux and macOS, Bash reads this form as the same path. A name holds no `/` and a
    /// normalized path has no `.` part, so no path that prints as it is
    /// starts, after its root, with this mark. Two normalized paths thus
    /// never print the same text, except where the redactor hides a secret.
    ///
    /// The redactor reads the text that `Path::to_string_lossy` gives, with
    /// or without the mark, and also the quoted form.
    pub fn native_path(self, path: &Path, separators: Separators) -> Self {
        let spelled = |text: &str| match separators {
            Separators::Native => text.to_owned(),
            Separators::Slash => text.replace(is_separator, "/"),
        };
        if let Some(text) = path.to_str().filter(|text| is_plain(text)) {
            return self.input(spelled(text));
        }
        let mut pieces = pieces(path);
        let root = root_length(path);
        let root: String = match pieces.first_mut() {
            Some(Piece::Text(first)) if first.get(..root).is_some_and(is_plain) => {
                first.drain(..root).collect()
            }
            _ => String::new(),
        };
        let quoted = self
            .input(spelled(&root))
            .part(Part::Layout(fixed!("./$'")));
        pieces
            .into_iter()
            .fold(quoted, |message, piece| match piece {
                Piece::Text(run) => message.escaped_input(&spelled(&run), Escape::DollarQuoted),
                Piece::Unit(unit) => message.escaped_input("\u{fffd}", Escape::Unit(unit)),
            })
            .part(Part::Layout(fixed!("'")))
    }
}

/// Whether a text prints as it is, without the quoted form.
fn is_plain(text: &str) -> bool {
    !text.contains(char::is_control)
}

/// The length in bytes of the root of a path, such as `/` or `C:\`.
fn root_length(path: &Path) -> usize {
    path.components()
        .take_while(|part| matches!(part, Component::Prefix(_) | Component::RootDir))
        .map(|part| part.as_os_str().len())
        .sum()
}

#[cfg(test)]
#[path = "_tests_/native_path_tests.rs"]
mod native_path_tests;
