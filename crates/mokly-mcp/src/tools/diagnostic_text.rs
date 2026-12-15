//! The character bound for diagnostic text in both tool answers.

use std::borrow::Cow;

const LIMIT: usize = 8_000;

/// Keep the longest prefix that fits with its omission mark in 8,000 characters.
pub(super) fn bounded(text: &str) -> Cow<'_, str> {
    let count = text.chars().count();
    if count <= LIMIT {
        return Cow::Borrowed(text);
    }

    let excess = count - LIMIT;
    let mut omitted = excess;
    loop {
        let mark = format!(" … {omitted} more characters");
        let mark_length = mark.chars().count();
        let required = excess + mark_length;
        if required == omitted {
            let mut result: String = text.chars().take(LIMIT - mark_length).collect();
            result.push_str(&mark);
            return Cow::Owned(result);
        }
        omitted = required;
    }
}

#[cfg(test)]
#[path = "_tests_/diagnostic_text_tests.rs"]
mod diagnostic_text_tests;
