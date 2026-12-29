//! Terminal text whose input parts the redactor made safe.

use std::fmt;
use std::ops::{Add, Deref};

use mokly_model::fixed::Fixed;
use unicode_width::UnicodeWidthChar;

use super::computed::Computed;

/// Terminal text whose input parts the redactor made safe. Only the
/// redactor, fixed text from the [`fixed!`](mokly_model::fixed!) macro, and
/// computed values make one, so a terminal writer that takes it cannot print
/// input that skipped the redactor.
///
/// Each operation only removes text or adds fixed text, computed text, or
/// another safe text.
#[derive(Clone, Default, PartialEq, Eq)]
pub struct SafeText(String);

impl SafeText {
    /// Wrap the output of the redactor. Only the redactor calls it.
    pub(super) fn redacted(text: String) -> Self {
        Self(text)
    }

    /// Return the text.
    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// Add another safe text at the end.
    pub fn push(&mut self, other: &SafeText) {
        self.0.push_str(&other.0);
    }

    /// Add fixed text at the end: a string literal compiled into the binary,
    /// which only the [`fixed!`](mokly_model::fixed!) macro builds.
    pub fn push_fixed(&mut self, text: Fixed) {
        self.0.push_str(text.as_str());
    }

    /// Add a value that Mokly computes at the end.
    pub fn push_computed(&mut self, value: impl Computed) {
        self.0.push_str(&value.to_string());
    }

    /// Add fixed text `count` times at the end, such as the padding of a
    /// column or the border of a panel. The text is a string literal that
    /// only the [`fixed!`](mokly_model::fixed!) macro builds.
    pub fn push_repeated(&mut self, text: Fixed, count: usize) {
        self.0.push_str(&text.as_str().repeat(count));
    }

    /// Truncate the text to `columns` display columns, or to 80 when
    /// `columns` is 0, and keep each complete ANSI CSI sequence. It removes
    /// text and adds only the fixed ellipsis and the fixed colour reset.
    pub fn bounded(&self, columns: usize) -> SafeText {
        Self(bounded(&self.0, columns, false))
    }

    /// Bound the text like [`bounded`](Self::bounded), and count a character in its
    /// emoji form as two columns, as terminals draw it. A line that a terminal
    /// redraws in place must not wrap, so it needs this count.
    pub fn on_one_row(&self, columns: usize) -> SafeText {
        Self(bounded(&self.0, columns, true))
    }

    /// Return the text after `prefix`, or `None` when the text does not start
    /// with it.
    pub fn strip_prefix(&self, prefix: &str) -> Option<SafeText> {
        self.0
            .strip_prefix(prefix)
            .map(|rest| Self(rest.to_owned()))
    }

    /// Return the text before `suffix`, or `None` when the text does not end
    /// with it.
    pub fn strip_suffix(&self, suffix: &str) -> Option<SafeText> {
        self.0
            .strip_suffix(suffix)
            .map(|rest| Self(rest.to_owned()))
    }

    /// Return the text without white space at its start and its end.
    pub fn trim(&self) -> SafeText {
        Self(self.0.trim().to_owned())
    }

    /// Return the text without white space at its end.
    pub fn trim_end(&self) -> SafeText {
        Self(self.0.trim_end().to_owned())
    }

    /// Split the text at each line feed, as `str::split('\n')` does.
    pub fn split_line_feeds(&self) -> Vec<SafeText> {
        self.0
            .split('\n')
            .map(|line| Self(line.to_owned()))
            .collect()
    }

    /// Split the text into lines, as `str::lines` does.
    pub fn split_lines(&self) -> Vec<SafeText> {
        self.0.lines().map(|line| Self(line.to_owned())).collect()
    }
}

/// A safe text of one fixed text, a string literal that only the
/// [`fixed!`](mokly_model::fixed!) macro builds.
impl From<Fixed> for SafeText {
    fn from(text: Fixed) -> Self {
        Self(text.as_str().to_owned())
    }
}

/// Joins two safe texts.
impl Add<&SafeText> for SafeText {
    type Output = SafeText;

    fn add(mut self, other: &SafeText) -> SafeText {
        self.push(other);
        self
    }
}

impl Deref for SafeText {
    type Target = str;

    fn deref(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for SafeText {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Display::fmt(&self.0, formatter)
    }
}

impl fmt::Debug for SafeText {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Debug::fmt(&self.0, formatter)
    }
}

impl PartialEq<str> for SafeText {
    fn eq(&self, other: &str) -> bool {
        self.as_str() == other
    }
}

impl PartialEq<&str> for SafeText {
    fn eq(&self, other: &&str) -> bool {
        self.as_str() == *other
    }
}

impl PartialEq<String> for SafeText {
    fn eq(&self, other: &String) -> bool {
        self.as_str() == other.as_str()
    }
}

/// Joins the texts in order, with no separator.
impl FromIterator<SafeText> for SafeText {
    fn from_iter<I: IntoIterator<Item = SafeText>>(texts: I) -> Self {
        Self(texts.into_iter().map(|text| text.0).collect())
    }
}

/// The selector that gives the character before it its emoji form.
const EMOJI_FORM: char = '\u{fe0f}';

/// Truncate by display columns, retaining complete ANSI CSI sequences. `emoji`
/// counts the emoji form of a character.
fn bounded(text: &str, columns: usize, emoji: bool) -> String {
    let columns = if columns > 0 { columns } else { 80 };
    let mut tokens = Vec::new();
    let mut characters = text.chars().peekable();
    let mut width = 0;
    while let Some(character) = characters.next() {
        if character == '\x1b' {
            let mut sequence = String::from(character);
            if characters.next() != Some('[') {
                continue;
            }
            sequence.push('[');
            let mut complete = false;
            for character in characters.by_ref() {
                sequence.push(character);
                if ('@'..='~').contains(&character) {
                    complete = true;
                    break;
                }
            }
            if complete {
                tokens.push((sequence, 0));
            }
        } else {
            if emoji
                && character == EMOJI_FORM
                && let Some((token, size @ 1)) = tokens.last_mut()
            {
                token.push(character);
                *size = 2;
                width += 1;
                continue;
            }
            let size = character.width().unwrap_or(0);
            width += size;
            tokens.push((character.to_string(), size));
        }
    }
    if width <= columns {
        return tokens.into_iter().map(|(token, _)| token).collect();
    }
    let mut result = String::new();
    let mut kept = 0;
    let mut styled = false;
    for (token, width) in tokens {
        if kept + width > columns - 1 {
            break;
        }
        styled |= token.starts_with('\x1b');
        kept += width;
        result.push_str(&token);
    }
    result.push('…');
    if styled {
        result.push_str("\x1b[0m");
    }
    result
}

#[cfg(test)]
#[path = "_tests_/safe_text_tests.rs"]
mod safe_text_tests;
