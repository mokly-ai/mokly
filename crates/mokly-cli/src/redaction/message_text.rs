//! The text of a diagnostic or an error that another Mokly crate writes,
//! added to a message as fixed copy and input.

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::{MessagePart, MessageText};

use super::message::{LineFeeds, Message, Part};

impl Message {
    /// Add the text of a diagnostic or an error that another Mokly crate
    /// writes, on one line: as [`Message::text_with`] for
    /// [`LineFeeds::Escape`].
    pub fn text(self, text: &MessageText) -> Self {
        self.text_with(text, LineFeeds::Escape)
    }

    /// Add the text of a diagnostic or an error that another Mokly crate
    /// writes. Each fixed part becomes fixed copy, with
    /// [`Message::line_feed`] for each of its line feeds. Each input part
    /// becomes input with the line feeds of the layout, as
    /// [`Message::input_with`] adds it. Each escaped value becomes input that
    /// prints in its escaped form in each layout. Each part that does not
    /// print stays text that does not print, as the kind of its part.
    pub fn text_with(self, text: &MessageText, feeds: LineFeeds) -> Self {
        text.parts().iter().fold(self, |message, part| match part {
            MessagePart::Fixed(words) => message.fixed_with(*words, feeds),
            MessagePart::Input(value) => message.input_with(value, feeds),
            MessagePart::InputLines(value) => message.input_with(value, feeds),
            MessagePart::Escaped(input) => message.escaped_input(input.value(), input.escape()),
            MessagePart::LeftOut(part) => message.left_out(left_out(part)),
        })
    }

    /// Add text of a failure that the message leaves out: each part as text
    /// that does not print. A match reads or leaves out each part.
    pub(crate) fn left_out_text(self, text: &MessageText) -> Self {
        text.parts()
            .iter()
            .fold(self, |message, part| message.left_out(left_out(part)))
    }

    /// Add the parts of another message as text that does not print, such as a
    /// failure that printed before. A match reads or leaves out each part, and
    /// reads an escaped value raw or in its escaped form.
    pub(crate) fn left_out_message(self, other: Message) -> Self {
        other
            .parts()
            .iter()
            .cloned()
            .fold(self, |message, part| message.left_out(part))
    }

    /// Add `printed`, which prints in the place of `text` of a failure, such
    /// as other words between its two causes. A match reads `text` or
    /// `printed`, never both, and a secret that spans the place hides all of
    /// `printed`. When `text` is empty, `printed` adds to the failure, and a
    /// match reads it or leaves it out. A part of `text` that does not print
    /// stays a part that a match reads or leaves out.
    pub(crate) fn in_place_of(self, text: &MessageText, printed: impl Into<Message>) -> Self {
        self.cut_text(text)
            .part(Part::BreakStart(fixed!("")))
            .append(printed.into())
            .part(Part::BreakEnd(fixed!("")))
    }

    /// Return true when the message prints on more than one line.
    pub(crate) fn has_line_breaks(&self) -> bool {
        self.parts().iter().any(|part| match part {
            Part::Input(_) | Part::Escaped(..) | Part::EscapedLineFeed => false,
            part => part.prints() && part.text().contains('\n'),
        })
    }

    /// Add the text that the next break prints in the place of.
    pub(super) fn cut_text(self, text: &MessageText) -> Self {
        text.parts().iter().fold(self, |message, part| {
            let cut = left_out(part);
            if part.is_left_out() {
                message.left_out(cut)
            } else {
                message.part(Part::Cut(Box::new(cut)))
            }
        })
    }

    /// Add fixed copy with the line feeds of the layout: each piece of the
    /// literal between its line feeds as fixed copy, and
    /// [`Message::line_feed`] between the pieces.
    fn fixed_with(self, words: Fixed, feeds: LineFeeds) -> Self {
        let mut pieces = words.split_line_feeds();
        let message = match pieces.next() {
            Some(first) => self.fixed(first),
            None => self,
        };
        pieces.fold(message, |message, piece| {
            message.line_feed(feeds).fixed(piece)
        })
    }
}

/// The part of a message for a part that does not print: fixed text stays
/// fixed, an escaped value keeps its escape, so a match reads both spellings,
/// and each other part is input.
pub(super) fn left_out(part: &MessagePart) -> Part {
    match part {
        MessagePart::Fixed(words) => Part::Fixed(*words),
        MessagePart::LeftOut(part) => left_out(part),
        MessagePart::Escaped(input) => Part::Escaped(input.value().to_owned(), input.escape()),
        part => Part::Input(part.text().to_owned()),
    }
}

#[cfg(test)]
#[path = "_tests_/message_text_tests.rs"]
mod message_text_tests;
