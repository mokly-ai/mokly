//! The text of a diagnostic or an error that another Mokly crate writes,
//! added to a message as fixed copy and input.

use mokly_model::message_text::{MessagePart, MessageText};

use super::message::{LineFeeds, Message};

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
    /// [`Message::input_with`] adds it.
    pub fn text_with(self, text: &MessageText, feeds: LineFeeds) -> Self {
        text.parts().iter().fold(self, |message, part| match part {
            MessagePart::Fixed(words) => message.fixed_with(words, feeds),
            MessagePart::Input(value) => message.input_with(value, feeds),
        })
    }

    /// Add copy from Mokly's source code with the line feeds of the layout:
    /// [`Message::line_feed`] in place of each of its line feeds.
    fn fixed_with(mut self, mut words: &'static str, feeds: LineFeeds) -> Self {
        while let Some((line, rest)) = words.split_once('\n') {
            self = self.fixed(line).line_feed(feeds);
            words = rest;
        }
        self.fixed(words)
    }
}

#[cfg(test)]
#[path = "_tests_/message_text_tests.rs"]
mod message_text_tests;
