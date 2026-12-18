//! Map byte offsets in authored HTML to source lines and columns.

use std::iter;

use mokly_model::catalogue::SourceLocation;

/// The line starts of one authored text and the source position of its first character.
pub(crate) struct Locator {
    path: String,
    text: String,
    line_starts: Vec<usize>,
    line: usize,
    column: usize,
    shift: usize,
}

impl Locator {
    /// Index `text`, which starts at `line` and `column` of `path`.
    ///
    /// A leading byte order mark is not a column, as the parser drops it.
    pub(crate) fn new(text: &str, path: &str, line: usize, column: usize) -> Self {
        Self::index(text, path, line, column, false)
    }

    /// Index a template's complete authored file, including CR and CRLF line endings.
    pub(crate) fn authored(text: &str, path: &str) -> Self {
        Self::index(text, path, 1, 1, true)
    }

    fn index(text: &str, path: &str, line: usize, column: usize, bare_cr: bool) -> Self {
        let shift = if text.starts_with('\u{feff}') {
            '\u{feff}'.len_utf8()
        } else {
            0
        };
        let text = text.get(shift..).unwrap_or_default().to_owned();
        let bytes = text.as_bytes();
        let breaks = bytes.iter().enumerate().filter_map(|(index, byte)| {
            (*byte == b'\n' || (bare_cr && *byte == b'\r' && bytes.get(index + 1) != Some(&b'\n')))
                .then_some(index + 1)
        });
        let line_starts = iter::once(0).chain(breaks).collect();
        Self {
            path: path.into(),
            text,
            line_starts,
            line,
            column,
            shift,
        }
    }

    /// The source position of a byte offset in the original text, with columns in characters.
    pub(crate) fn locate(&self, offset: usize) -> SourceLocation {
        let offset = offset.saturating_sub(self.shift).min(self.text.len());
        let index = self
            .line_starts
            .partition_point(|start| *start <= offset)
            .saturating_sub(1);
        let start = self.line_starts.get(index).copied().unwrap_or_default();
        let first = if index == 0 { self.column } else { 1 };
        let characters = self
            .text
            .get(start..offset)
            .map_or(0, |text| text.chars().count());
        SourceLocation {
            path: self.path.clone(),
            line: self.line + index,
            column: first + characters,
            export: None,
        }
    }
}
