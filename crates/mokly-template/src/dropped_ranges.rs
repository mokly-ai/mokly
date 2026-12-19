//! Authored bytes that the MiniJinja lexer consumes without emitting data.

use std::ops::Range;

#[derive(Default)]
pub(crate) struct DroppedRanges(Vec<Range<usize>>);

impl DroppedRanges {
    pub(crate) fn push(&mut self, range: Range<usize>) {
        if !range.is_empty() {
            if let Some(last) = self.0.last_mut().filter(|last| last.end == range.start) {
                last.end = range.end;
            } else {
                self.0.push(range);
            }
        }
    }

    pub(crate) fn after(&self, offset: usize) -> Option<&Range<usize>> {
        self.0
            .get(self.0.partition_point(|range| range.end <= offset))
    }

    pub(crate) fn skip(&self, offset: usize) -> usize {
        self.after(offset)
            .filter(|range| range.contains(&offset))
            .map_or(offset, |range| range.end)
    }

    pub(crate) fn trim(&self, range: Range<usize>) -> Range<usize> {
        let start = self.skip(range.start).min(range.end);
        let index = self.0.partition_point(|dropped| dropped.start < range.end);
        let end = index
            .checked_sub(1)
            .and_then(|index| self.0.get(index))
            .filter(|dropped| range.end <= dropped.end)
            .map_or(range.end, |dropped| dropped.start.max(start));
        start..end
    }
}
