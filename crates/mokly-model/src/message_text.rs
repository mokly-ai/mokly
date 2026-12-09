//! The text of a diagnostic or an error that a Mokly crate writes, as fixed
//! words of Mokly's source code and input values from outside it.
//!
//! Each fixed word is a [`Fixed`]: a string literal that only the
//! [`fixed!`](crate::fixed!) macro builds. A reader that hides secrets, such
//! as the redactor of the CLI, hides them only in the input values, so a
//! short secret never changes Mokly's own words.

use std::cmp::Ordering;
use std::fmt::Display;

use crate::fixed::Fixed;

/// One part of a [`MessageText`].
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum MessagePart {
    /// A string literal of Mokly's source code, which only the
    /// [`fixed!`](crate::fixed!) macro builds, such as the words of a
    /// sentence or a crate tag.
    Fixed(Fixed),
    /// A value from outside Mokly's source code, such as an authored name, a
    /// path, or the text of a parser or of the system.
    Input(String),
}

/// The text of one diagnostic or error, as fixed parts and input parts in
/// order.
///
/// Two texts are equal, and sort, by their joined text only. Warnings sort
/// and deduplicate by their text, and one text can come with other parts,
/// for example from two producers.
#[derive(Clone, Debug, Default)]
pub struct MessageText {
    parts: Vec<MessagePart>,
}

impl MessagePart {
    /// Return the text of the part.
    pub fn text(&self) -> &str {
        match self {
            Self::Fixed(text) => text.as_str(),
            Self::Input(text) => text,
        }
    }
}

impl MessageText {
    /// Start a text with no parts.
    pub fn new() -> Self {
        Self::default()
    }

    /// Add words of Mokly's source code, as [`MessageText::push_fixed`] does.
    pub fn fixed(mut self, text: Fixed) -> Self {
        self.push_fixed(text);
        self
    }

    /// Add a value from outside Mokly's source code, as
    /// [`MessageText::push_input`] does.
    pub fn input(mut self, value: impl Display) -> Self {
        self.push_input(value);
        self
    }

    /// Add the parts of another text after the parts of this one.
    pub fn append(mut self, other: MessageText) -> Self {
        self.parts.extend(other.parts);
        self
    }

    /// Add a string literal of Mokly's source code, which only the
    /// [`fixed!`](crate::fixed!) macro builds. Its only control character can
    /// be the line feed, which a reader may print as a line break.
    pub fn push_fixed(&mut self, text: Fixed) {
        self.parts.push(MessagePart::Fixed(text));
    }

    /// Add a value from outside Mokly's source code, formatted at once. A
    /// reader that hides secrets hides them in it.
    pub fn push_input(&mut self, value: impl Display) {
        self.parts.push(MessagePart::Input(value.to_string()));
    }

    /// Return the parts in order.
    pub fn parts(&self) -> &[MessagePart] {
        &self.parts
    }

    /// Return the texts of the parts, joined in order.
    pub fn joined(&self) -> String {
        self.parts.iter().map(MessagePart::text).collect()
    }

    /// Return true when no part has text.
    pub fn is_empty(&self) -> bool {
        self.parts.iter().all(|part| part.text().is_empty())
    }

    /// Return the length of the joined text in bytes.
    pub fn len(&self) -> usize {
        self.parts.iter().map(|part| part.text().len()).sum()
    }

    /// Estimate the heap memory that the text holds in bytes: the capacity of
    /// the part list and the capacity of each input value. A fixed part holds
    /// no heap memory.
    pub fn heap_bytes(&self) -> usize {
        let inputs: usize = self
            .parts
            .iter()
            .map(|part| match part {
                MessagePart::Fixed(_) => 0,
                MessagePart::Input(value) => value.capacity(),
            })
            .sum();
        self.parts.capacity() * size_of::<MessagePart>() + inputs
    }

    /// Return the bytes of the joined text in order, without joining them.
    fn bytes(&self) -> impl Iterator<Item = u8> {
        self.parts.iter().flat_map(|part| part.text().bytes())
    }
}

/// A text of one fixed part.
impl From<Fixed> for MessageText {
    fn from(text: Fixed) -> Self {
        Self::new().fixed(text)
    }
}

/// Compares the joined texts, without joining them.
impl PartialEq for MessageText {
    fn eq(&self, other: &Self) -> bool {
        self.bytes().eq(other.bytes())
    }
}

impl Eq for MessageText {}

impl PartialOrd for MessageText {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

/// Orders the joined texts as `str` orders them, without joining them.
impl Ord for MessageText {
    fn cmp(&self, other: &Self) -> Ordering {
        self.bytes().cmp(other.bytes())
    }
}

/// Compares the joined text with the string.
impl PartialEq<str> for MessageText {
    fn eq(&self, other: &str) -> bool {
        self.bytes().eq(other.bytes())
    }
}

/// Compares the joined text with the string.
impl PartialEq<&str> for MessageText {
    fn eq(&self, other: &&str) -> bool {
        *self == **other
    }
}

#[cfg(test)]
#[path = "_tests_/message_text_tests.rs"]
mod message_text_tests;
