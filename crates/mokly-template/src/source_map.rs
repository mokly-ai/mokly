//! Map byte ranges in lowered template source back to the authored body.

use std::ops::Range;

use minijinja::Error;

use crate::value_path::PathKind;

struct Piece {
    lowered: Range<usize>,
    authored: Range<usize>,
    copied: bool,
}

struct TagSite {
    source: Range<usize>,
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
        if let Some(offset) = self.error_source(error) {
            return Some(self.opener_at(offset));
        }
        let line = u16::try_from(error.line()?).ok()?;
        let index = self
            .line_openers
            .binary_search_by_key(&line, |&(lowered_line, _)| lowered_line)
            .ok()?;
        Some(self.line_openers[index].1)
    }

    pub(crate) fn opener_at(&self, offset: usize) -> usize {
        self.tag_at(offset).map_or(offset, |tag| tag.opener)
    }

    pub(crate) fn value_path_error(&self, error: &Error) -> bool {
        self.error_source(error)
            .and_then(|offset| self.value_path(offset))
            .is_some()
    }

    pub(crate) fn value_path(&self, offset: usize) -> Option<(PathKind, usize)> {
        let tag = self.tag_at(offset)?;
        Some((tag.path_kind?, tag.opener))
    }

    fn error_source(&self, error: &Error) -> Option<usize> {
        Some(self.start(error.range()?.start))
    }

    /// Index the first tag on each lowered line with MiniJinja's LF line count.
    fn index_lines(&mut self, lowered: &str) {
        let mut breaks = lowered
            .match_indices('\n')
            .map(|(offset, _)| offset)
            .peekable();
        let mut line = 1u16;
        for tag in &self.tags {
            let index = self
                .pieces
                .partition_point(|piece| piece.authored.end <= tag.source.start);
            let Some(piece) = self.pieces.get(index) else {
                continue;
            };
            let start = if piece.copied {
                piece.lowered.start + tag.source.start - piece.authored.start
            } else {
                piece.lowered.start
            };
            while breaks.next_if(|offset| *offset < start).is_some() {
                line = line.saturating_add(1);
            }
            if self
                .line_openers
                .last()
                .is_none_or(|&(last, _)| last != line)
            {
                self.line_openers.push((line, tag.opener));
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

pub(crate) struct SourceWriter<'a> {
    authored: &'a str,
    lowered: String,
    map: SourceMap,
}

impl<'a> SourceWriter<'a> {
    pub(crate) fn new(authored: &'a str) -> Self {
        Self {
            authored,
            lowered: String::with_capacity(authored.len()),
            map: SourceMap::default(),
        }
    }

    pub(crate) fn copy(&mut self, range: Range<usize>) {
        self.push(&self.authored[range.clone()], range, true);
    }

    pub(crate) fn replace(&mut self, generated: &str, range: Range<usize>) {
        self.push(generated, range, false);
    }

    pub(crate) fn tag(&mut self, source: Range<usize>, opener: usize, output_start: usize) {
        self.record_tag(source, opener, output_start, None);
    }

    pub(crate) fn value_path(&mut self, source: Range<usize>, opener: usize, kind: PathKind) {
        self.record_tag(source, opener, opener, Some(kind));
    }

    fn record_tag(
        &mut self,
        source: Range<usize>,
        opener: usize,
        output_start: usize,
        path_kind: Option<PathKind>,
    ) {
        self.map.tags.push(TagSite {
            source,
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
