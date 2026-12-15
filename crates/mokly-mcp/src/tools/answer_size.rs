//! Keep ordered items within the character limit of one JSON text answer.

use serde::Serialize;

/// The most characters in the JSON text of one answer.
const LIMIT: usize = 50_000;

/// Whether the encoded answer fits in one text.
pub(super) fn fits(text: &str) -> bool {
    characters(text) <= LIMIT
}

/// The space used by a cut answer, including its count of omitted items.
pub(super) struct AnswerSize {
    length: usize,
    omitted: usize,
    full: bool,
}

impl AnswerSize {
    /// Start with the text that omits all items and gives the hint.
    pub(super) fn new(empty: &str, omitted: usize) -> Self {
        Self {
            length: characters(empty),
            omitted,
            full: false,
        }
    }

    /// Keep the first items that fit. Each call adds items to a separate
    /// array. Once an item does not fit, no later item can pass it.
    pub(super) fn keep<'a, T: Serialize>(
        &mut self,
        items: &'a [T],
    ) -> Result<&'a [T], serde_json::Error> {
        if self.full {
            return Ok(&[]);
        }
        for (kept, item) in items.iter().enumerate() {
            let shorter_count = digits(self.omitted) - digits(self.omitted - 1);
            let next =
                self.length + usize::from(kept > 0) + characters(&serde_json::to_string(item)?)
                    - shorter_count;
            if next > LIMIT {
                self.full = true;
                return Ok(&items[..kept]);
            }
            self.length = next;
            self.omitted -= 1;
        }
        Ok(items)
    }

    /// How many items the cut answer leaves out.
    pub(super) fn omitted(&self) -> usize {
        self.omitted
    }
}

fn characters(text: &str) -> usize {
    text.chars().count()
}

fn digits(count: usize) -> usize {
    count.checked_ilog10().map_or(1, |power| power as usize + 1)
}
