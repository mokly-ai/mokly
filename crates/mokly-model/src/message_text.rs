//! The text of a diagnostic or an error that a Mokly crate writes, as fixed
//! words of Mokly's source code and input values from outside it.
//!
//! Each fixed word is a [`Fixed`]: a string literal that only the
//! [`fixed!`](crate::fixed!) macro builds. A reader that hides secrets, such
//! as the redactor of the CLI, hides them only in the input values, so a
//! short secret never changes Mokly's own words. An input value that prints
//! escaped stays raw in its part, so the reader matches the value itself. Text
//! that does not print, such as extra white space, stays in its own part, so
//! the reader still matches it with the text around it.

use std::borrow::Cow;
use std::cmp::Ordering;
use std::fmt::Display;

use crate::escaped_input::{Escape, EscapedInput};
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
    /// A value like [`MessagePart::Input`] whose line feeds are layout: the text
    /// of a tool or an error of unknown origin, which can hold a JavaScript
    /// stack. A reader that prints several lines can break a line at each one.
    /// The boxed text keeps each part as small as a plain input part.
    InputLines(Box<str>),
    /// A value from outside Mokly's source code, like
    /// [`MessagePart::Input`], that prints in an escaped form, such as the
    /// body of a JSON string. The part holds the raw value, so a reader that
    /// hides secrets matches the value itself and escapes it only when it
    /// writes it. The box keeps each part as small as a plain input part.
    Escaped(Box<EscapedInput>),
    /// A fixed part or an input part that does not print, such as the extra
    /// white space of an attribute value or a crate tag that a reader leaves
    /// out. A reader that hides secrets matches its text with the text around
    /// it, as the kind of its part. The box keeps each part as small as a
    /// plain input part.
    LeftOut(Box<MessagePart>),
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
    /// Return the text of the part before any escape: the words of a fixed
    /// part, or the raw value of an input part. A reader that hides secrets
    /// matches this text.
    pub fn text(&self) -> &str {
        match self {
            Self::Fixed(text) => text.as_str(),
            Self::Input(text) => text,
            Self::InputLines(text) => text,
            Self::Escaped(input) => input.value(),
            Self::LeftOut(part) => part.text(),
        }
    }

    /// Return the text that the part prints: its text, with an escaped value
    /// in its escaped form, and nothing for a part that does not print.
    pub fn printed(&self) -> Cow<'_, str> {
        match self {
            Self::Escaped(input) => Cow::Owned(input.printed()),
            Self::LeftOut(_) => Cow::Borrowed(""),
            part => Cow::Borrowed(part.text()),
        }
    }

    /// Return true when the part prints none of its text.
    pub fn is_left_out(&self) -> bool {
        matches!(self, Self::LeftOut(_))
    }

    /// Return the size in bytes of each heap allocation of the part: none for
    /// a fixed part, the capacity of an input value, the box and the capacity
    /// of an escaped value, and the box of a part that does not print with the
    /// allocations of the part in it.
    pub fn allocations(&self) -> impl Iterator<Item = usize> {
        let (left_out, part) = match self {
            Self::LeftOut(part) => (Some(size_of::<MessagePart>()), part.as_ref()),
            part => (None, part),
        };
        let (boxed, value) = match part {
            Self::Fixed(_) | Self::LeftOut(_) => (None, None),
            Self::Input(value) => (None, Some(value.capacity())),
            Self::InputLines(value) => (None, Some(value.len())),
            Self::Escaped(input) => (Some(size_of::<EscapedInput>()), Some(input.capacity())),
        };
        left_out.into_iter().chain(boxed).chain(value)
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

    /// Add a value from outside Mokly's source code that can hold several lines,
    /// as [`MessageText::push_input_lines`] does.
    pub fn input_lines(mut self, value: impl Display) -> Self {
        self.push_input_lines(value);
        self
    }

    /// Add a value from outside Mokly's source code that prints in an
    /// escaped form, as [`MessageText::push_escaped_input`] does.
    pub fn escaped_input(mut self, value: impl Display, escape: Escape) -> Self {
        self.push_escaped_input(value, escape);
        self
    }

    /// Add a part that does not print, as [`MessageText::push_left_out`]
    /// does.
    pub fn left_out(mut self, part: MessagePart) -> Self {
        self.push_left_out(part);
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

    /// Add a value from outside Mokly's source code, formatted at once, whose line
    /// feeds are layout, such as the text of a tool with a JavaScript stack.
    pub fn push_input_lines(&mut self, value: impl Display) {
        self.parts
            .push(MessagePart::InputLines(value.to_string().into()));
    }

    /// Add a value from outside Mokly's source code, formatted at once, that
    /// prints in an escaped form. A reader that hides secrets matches the raw
    /// value and escapes it only when it writes it.
    pub fn push_escaped_input(&mut self, value: impl Display, escape: Escape) {
        let input = EscapedInput::new(value, escape);
        self.parts.push(MessagePart::Escaped(Box::new(input)));
    }

    /// Add a fixed part or an input part that does not print. A reader that
    /// hides secrets matches its text with the text around it, as the kind of
    /// the part. A part that already does not print is added as it is.
    pub fn push_left_out(&mut self, part: MessagePart) {
        let part = match part {
            MessagePart::LeftOut(part) => *part,
            part => part,
        };
        self.parts.push(MessagePart::LeftOut(Box::new(part)));
    }

    /// Return the parts in order.
    pub fn parts(&self) -> &[MessagePart] {
        &self.parts
    }

    /// Return the printed texts of the parts, joined in order: each escaped
    /// value in its escaped form.
    pub fn joined(&self) -> String {
        self.parts.iter().map(MessagePart::printed).collect()
    }

    /// Estimate the heap memory that the text holds in bytes: the capacity of
    /// the part list and each heap allocation of its parts. A fixed part holds
    /// no heap memory.
    pub fn heap_bytes(&self) -> usize {
        let parts: usize = self.parts.iter().flat_map(MessagePart::allocations).sum();
        self.part_list_bytes() + parts
    }

    /// Return the heap memory of the part list in bytes: its capacity times
    /// the size of one part. Each input value holds its own allocation.
    pub fn part_list_bytes(&self) -> usize {
        self.parts.capacity() * size_of::<MessagePart>()
    }

    /// Return the bytes of the joined text in order, without joining the
    /// parts. Only an escaped value builds its printed text.
    fn bytes(&self) -> impl Iterator<Item = u8> {
        self.parts.iter().flat_map(|part| {
            let (borrowed, owned) = match part.printed() {
                Cow::Borrowed(text) => (Some(text.bytes()), None),
                Cow::Owned(text) => (None, Some(text.into_bytes())),
            };
            borrowed
                .into_iter()
                .flatten()
                .chain(owned.into_iter().flatten())
        })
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
