//! The character bound for diagnostic text in both tool answers.

use std::borrow::Cow;

const LIMIT: usize = 8_000;

/// Keep the first 8,000 characters, with the count of any omitted characters.
pub(super) fn bounded(text: &str) -> Cow<'_, str> {
    let mut characters = text.char_indices();
    let Some((end, _)) = characters.nth(LIMIT) else {
        return Cow::Borrowed(text);
    };
    let omitted = 1 + characters.count();
    Cow::Owned(format!("{} … {omitted} more characters", &text[..end]))
}
