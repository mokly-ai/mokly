//! The pieces of a native path: its runs of valid Unicode and the units
//! between them that are not Unicode. Together they give each path exactly.

use std::fmt;
#[cfg(unix)]
use std::os::unix::ffi::OsStrExt;
#[cfg(windows)]
use std::os::windows::ffi::OsStrExt;
use std::path::Path;

/// One piece of a native path.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Piece {
    /// A run of valid Unicode that is not empty.
    Text(String),
    /// Units that are not Unicode.
    Unit(Unit),
}

/// Units of a native path that are not Unicode. `Path::to_string_lossy`
/// writes one U+FFFD in the place of each value. `Display` writes the units
/// as Rust's `Debug` form of a path does.
#[derive(Clone, Copy, Debug, Eq, Hash, Ord, PartialEq, PartialOrd)]
pub enum Unit {
    /// One to three bytes of a Unix path that are not UTF-8. Each byte after
    /// the first is `None` when there is none.
    Bytes(u8, Option<u8>, Option<u8>),
    /// An unpaired surrogate of a Windows path.
    Surrogate(u16),
}

/// Writes each byte as `\x` and two uppercase hex digits, and a surrogate as
/// `\u{` and its lowercase hex digits and `}`.
impl fmt::Display for Unit {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Bytes(first, second, third) => [Some(*first), *second, *third]
                .into_iter()
                .flatten()
                .try_for_each(|byte| write!(formatter, "\\x{byte:02X}")),
            Self::Surrogate(unit) => write!(formatter, "\\u{{{unit:x}}}"),
        }
    }
}

/// Return the pieces of a path on Unix, in order.
#[cfg(unix)]
pub fn pieces(path: &Path) -> Vec<Piece> {
    let mut pieces = Vec::new();
    for chunk in path.as_os_str().as_bytes().utf8_chunks() {
        if !chunk.valid().is_empty() {
            pieces.push(Piece::Text(chunk.valid().to_owned()));
        }
        let mut bytes = chunk.invalid().iter().copied();
        if let Some(first) = bytes.next() {
            pieces.push(Piece::Unit(Unit::Bytes(first, bytes.next(), bytes.next())));
        }
    }
    pieces
}

/// Return the pieces of a path on Windows, in order.
#[cfg(windows)]
pub fn pieces(path: &Path) -> Vec<Piece> {
    let mut pieces = Vec::new();
    for unit in char::decode_utf16(path.as_os_str().encode_wide()) {
        match (unit, pieces.last_mut()) {
            (Ok(character), Some(Piece::Text(run))) => run.push(character),
            (Ok(character), _) => pieces.push(Piece::Text(character.into())),
            (Err(error), _) => {
                pieces.push(Piece::Unit(Unit::Surrogate(error.unpaired_surrogate())));
            }
        }
    }
    pieces
}

/// Return the pieces of a path on another platform: the whole path, with
/// U+FFFD in the place of each unit that is not Unicode.
#[cfg(not(any(unix, windows)))]
pub fn pieces(path: &Path) -> Vec<Piece> {
    vec![Piece::Text(path.to_string_lossy().into_owned())]
}
