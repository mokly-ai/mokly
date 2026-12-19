//! Map byte ranges in lowered template source back to the authored body.

use std::iter::Peekable;
use std::ops::Range;
use std::vec::IntoIter;

use minijinja::Error;

use crate::value_path::PathKind;

struct Piece {
    lowered: Range<usize>,
    authored: Range<usize>,
    copied: bool,
}

struct TagSite {
    source: Range<usize>,
    lowered: Range<usize>,
    opener: usize,
    output_start: usize,
    path_kind: Option<PathKind>,
}

/// A sparse table of copied and generated pieces of a lowered template.
#[derive(Default)]
pub(crate) struct SourceMap {
    pieces: Vec<Piece>,
    tags: Vec<TagSite>,
    line_openers: Vec<(u16, usize)>,
}

impl SourceMap {
    pub(crate) fn range(&self, range: Range<usize>) -> Range<usize> {
        let start = self.start(range.start);
        if range.is_empty() {
            return start..start;
        }
        let end = self.piece_at(range.end - 1).map_or_else(
            || self.authored_end(),
            |piece| {
                if piece.copied {
                    piece.authored.start + range.end - piece.lowered.start
                } else {
                    piece.authored.end
                }
            },
        );
        start..end.max(start)
    }

    pub(crate) fn error_offset(&self, error: &Error) -> Option<usize> {
        self.error_source(error)
            .map(|offset| self.opener_at(offset))
            .or_else(|| self.tag_for_line(error).map(|tag| tag.opener))
    }

    fn tag_for_line(&self, error: &Error) -> Option<&TagSite> {
        let line = u16::try_from(error.line()?).ok()?;
        let index = self
            .line_openers
            .binary_search_by_key(&line, |&(lowered_line, _)| lowered_line)
            .ok()?;
        self.tags.get(self.line_openers[index].1)
    }

    pub(crate) fn opener_at(&self, offset: usize) -> usize {
        self.tag_at(offset).map_or(offset, |tag| tag.opener)
    }

    pub(crate) fn value_path_error(&self, error: &Error) -> bool {
        self.error_source(error)
            .map_or_else(|| self.tag_for_line(error), |offset| self.tag_at(offset))
            .is_some_and(|tag| tag.path_kind.is_some())
    }

    pub(crate) fn value_path(&self, offset: usize) -> Option<(PathKind, usize)> {
        let tag = self.tag_at(offset)?;
        Some((tag.path_kind?, tag.opener))
    }

    fn error_source(&self, error: &Error) -> Option<usize> {
        Some(self.start(error.range()?.start))
    }

    /// Each tag has a newline after its opener. Index its content lines with MiniJinja's LF count.
    fn index_lines(&mut self, lowered: &str) {
        let mut breaks = lowered
            .match_indices('\n')
            .map(|(offset, _)| offset)
            .peekable();
        let mut line = 1u16;
        for (index, tag) in self.tags.iter().enumerate() {
            while breaks
                .next_if(|offset| *offset < tag.lowered.start)
                .is_some()
            {
                line = line.saturating_add(1);
            }
            while breaks.next_if(|offset| *offset < tag.lowered.end).is_some() {
                line = line.saturating_add(1);
                if self
                    .line_openers
                    .last()
                    .is_none_or(|&(last, _)| last != line)
                {
                    self.line_openers.push((line, index));
                }
            }
        }
    }

    pub(crate) fn expression_range(&self, range: Range<usize>) -> Range<usize> {
        let mut source = self.range(range);
        if let Some(tag) = self.tag_at(source.start) {
            source.start = tag.output_start;
        }
        source
    }

    pub(crate) fn raw_pieces(
        &self,
        range: Range<usize>,
    ) -> impl Iterator<Item = (Range<usize>, Range<usize>, bool)> + '_ {
        let start = self
            .pieces
            .partition_point(|piece| piece.lowered.end <= range.start);
        self.pieces[start..]
            .iter()
            .take_while(move |piece| piece.lowered.start < range.end)
            .map(move |piece| {
                let lowered =
                    piece.lowered.start.max(range.start)..piece.lowered.end.min(range.end);
                let authored = if piece.copied {
                    let start = piece.authored.start + lowered.start - piece.lowered.start;
                    start..start + lowered.len()
                } else {
                    piece.authored.clone()
                };
                (lowered, authored, piece.copied)
            })
    }

    fn tag_at(&self, offset: usize) -> Option<&TagSite> {
        let index = self.tags.partition_point(|tag| tag.source.start <= offset);
        self.tags
            .get(index.checked_sub(1)?)
            .filter(|tag| tag.source.contains(&offset))
    }

    fn start(&self, offset: usize) -> usize {
        self.piece_at(offset).map_or_else(
            || self.authored_end(),
            |piece| {
                if piece.copied {
                    piece.authored.start + offset - piece.lowered.start
                } else {
                    piece.authored.start
                }
            },
        )
    }

    fn piece_at(&self, offset: usize) -> Option<&Piece> {
        let index = self
            .pieces
            .partition_point(|piece| piece.lowered.end <= offset);
        self.pieces.get(index)
    }

    fn authored_end(&self) -> usize {
        self.pieces.last().map_or(0, |piece| piece.authored.end)
    }
}

pub(crate) struct LiteralEdit {
    pub(crate) source: Range<usize>,
    pub(crate) text: &'static str,
}

impl LiteralEdit {
    pub(crate) fn quote(offset: usize) -> Self {
        Self {
            source: offset..offset,
            text: "\"",
        }
    }
}

pub(crate) struct SourceWriter<'a> {
    authored: &'a str,
    lowered: String,
    map: SourceMap,
    edits: Peekable<IntoIter<LiteralEdit>>,
}

impl<'a> SourceWriter<'a> {
    pub(crate) fn new(authored: &'a str, edits: Vec<LiteralEdit>) -> Self {
        Self {
            authored,
            lowered: String::with_capacity(authored.len()),
            map: SourceMap::default(),
            edits: edits.into_iter().peekable(),
        }
    }

    pub(crate) fn copy(&mut self, mut range: Range<usize>) {
        while let Some(edit) = self.edits.next_if(|edit| edit.source.end <= range.end) {
            if edit.source.start >= range.start {
                let copy = range.start..edit.source.start;
                self.push(&self.authored[copy.clone()], copy, true);
                range.start = edit.source.end;
                self.replace(edit.text, edit.source);
            }
        }
        self.push(&self.authored[range.clone()], range, true);
    }

    pub(crate) fn replace(&mut self, generated: &str, range: Range<usize>) {
        self.push(generated, range, false);
    }

    pub(crate) fn position(&self) -> usize {
        self.lowered.len()
    }

    pub(crate) fn tag(
        &mut self,
        lowered_start: usize,
        source: Range<usize>,
        opener: usize,
        output_start: usize,
    ) {
        self.record_tag(lowered_start, source, opener, output_start, None);
    }

    pub(crate) fn value_path(
        &mut self,
        lowered_start: usize,
        source: Range<usize>,
        opener: usize,
        kind: PathKind,
    ) {
        self.record_tag(lowered_start, source, opener, opener, Some(kind));
    }

    fn record_tag(
        &mut self,
        lowered_start: usize,
        source: Range<usize>,
        opener: usize,
        output_start: usize,
        path_kind: Option<PathKind>,
    ) {
        self.map.tags.push(TagSite {
            source,
            lowered: lowered_start..self.lowered.len(),
            opener,
            output_start,
            path_kind,
        });
    }

    pub(crate) fn finish(mut self) -> (String, SourceMap) {
        self.map.index_lines(&self.lowered);
        (self.lowered, self.map)
    }

    fn push(&mut self, text: &str, authored: Range<usize>, copied: bool) {
        if text.is_empty() {
            return;
        }
        let start = self.lowered.len();
        self.lowered.push_str(text);
        self.map.pieces.push(Piece {
            lowered: start..self.lowered.len(),
            authored,
            copied,
        });
    }
}
