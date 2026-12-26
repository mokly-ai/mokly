//! The HTML scanner's view of template text and its authored byte positions.

use std::borrow::Cow;
use std::ops::Range;

use crate::attribute_values::html_space;
use crate::lexer::Lexed;
use crate::tag_name::TagName;

/// HTML with comments, raw delimiters, and trimmed whitespace removed.
pub struct MarkupView<'a> {
    text: Cow<'a, str>,
    authored_len: usize,
    // Each entry maps a surviving run's start to its authored start.
    runs: Vec<(usize, usize)>,
    template_tags: Vec<Range<usize>>,
}

impl<'a> MarkupView<'a> {
    pub(crate) fn new(lexed: &Lexed<'a>, filled: &str) -> Self {
        let mut cursor = 0;
        let mut text = String::with_capacity(filled.len());
        let mut runs = Vec::new();
        for dropped in lexed.dropped.ranges() {
            if dropped.start > cursor {
                runs.push((text.len(), cursor));
                text.push_str(&filled[cursor..dropped.start]);
            }
            cursor = dropped.end;
        }
        if cursor < filled.len() {
            runs.push((text.len(), cursor));
            text.push_str(&filled[cursor..]);
        }
        let mut view = Self {
            text: Cow::Owned(text),
            authored_len: filled.len(),
            runs,
            template_tags: Vec::new(),
        };
        view.template_tags = lexed
            .tags
            .iter()
            .map(|tag| {
                let start = view.view_offset(tag.source.start);
                start..start + tag.source.len()
            })
            .collect();
        view
    }

    /// An identity view for source that has not been tokenized as a template.
    pub fn unmodified(text: &'a str) -> Self {
        Self {
            text: Cow::Borrowed(text),
            authored_len: text.len(),
            runs: vec![(0, 0)],
            template_tags: Vec::new(),
        }
    }

    /// Text for HTML tokenization. Active prints use fill bytes and statements use spaces.
    pub fn text(&self) -> &str {
        &self.text
    }

    /// Authored origin of the byte at this offset.
    pub fn authored_offset(&self, offset: usize) -> usize {
        if offset >= self.text.len() {
            return self.authored_len;
        }
        let index = self.runs.partition_point(|&(start, _)| start <= offset);
        self.runs
            .get(index.saturating_sub(1))
            .map_or(offset, |&(start, authored)| authored + offset - start)
    }

    /// Map a view range to the smallest authored range that contains its bytes.
    pub fn authored_range(&self, range: Range<usize>) -> Range<usize> {
        let start = self.authored_offset(range.start);
        let end = if range.is_empty() {
            start
        } else {
            self.authored_offset(range.end - 1) + 1
        };
        start..end
    }

    pub(crate) fn view_offset(&self, offset: usize) -> usize {
        let index = self
            .runs
            .partition_point(|&(_, authored)| authored <= offset);
        let Some(&(start, authored)) = index.checked_sub(1).and_then(|i| self.runs.get(i)) else {
            return 0;
        };
        let end = self
            .runs
            .get(index)
            .map_or(self.text.len(), |&(start, _)| start);
        (start + offset - authored).min(end)
    }

    /// Whether the range contains only authored text that MiniJinja writes as is.
    pub fn is_literal(&self, range: Range<usize>) -> bool {
        let index = self
            .template_tags
            .partition_point(|tag| tag.end <= range.start);
        self.template_tags
            .get(index)
            .is_none_or(|tag| tag.start >= range.end)
    }

    /// Whether an HTML token's tag name is complete and literal.
    ///
    /// A statement adjacent to the end can continue the name after rendering.
    pub fn literal_tag_name(&self, start: usize, length: usize) -> bool {
        let end = start + length;
        self.is_literal(start..end + 1)
            && self
                .text
                .as_bytes()
                .get(end)
                .is_some_and(|&byte| html_space(byte) || matches!(byte, b'/' | b'>'))
    }

    /// Read a token's name in the comment-free markup view.
    pub fn tag_name<'b>(&self, start: usize, name: &'b str, length: usize) -> TagName<'b> {
        let literal = self.literal_tag_name(start, length);
        if literal {
            return TagName::new(name, true);
        }
        let index = self.template_tags.partition_point(|tag| tag.end <= start);
        let prefix_len = self
            .template_tags
            .get(index)
            .map_or(length, |tag| tag.start.saturating_sub(start).min(length));
        let prefix = name.get(..prefix_len).unwrap_or(name);
        TagName::in_markup(name, false, prefix)
    }
}
