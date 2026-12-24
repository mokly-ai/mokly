//! The lines of the `MOKLY_DIAGNOSTIC=1` cause chain, each line after an
//! indent, with the text of the failure that they show.

use std::mem;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::{MessagePart, MessageText};

use super::message::{Message, Part};
use super::message_text::left_out;

/// The text of one failure, in order, as the cause chain prints it: the lines
/// that print, the text that the chain cuts, and the lines that print beside
/// the text.
#[derive(Default)]
pub struct Chain {
    pieces: Vec<Piece>,
}

/// One piece of a chain.
enum Piece {
    /// Lines of the text. At least one.
    Lines(Vec<Message>),
    /// Text that does not print, such as `: ` before a nested cause.
    Cut(MessageText),
    /// Mokly's words that print before the next line, in place of the text
    /// cut there.
    Heading(Fixed),
    /// Lines that are not part of the text at this place.
    Aside(Chain),
}

/// What stands between two printed lines of the text, or before the first or
/// after the last of them.
#[derive(Default)]
struct Between {
    cut: MessageText,
    heading: Option<Fixed>,
    asides: Vec<Chain>,
}

impl Chain {
    /// Start a chain with no text.
    pub fn new() -> Self {
        Self::default()
    }

    /// Add lines of the text.
    pub fn lines(mut self, lines: impl IntoIterator<Item = Message>) -> Self {
        let lines: Vec<Message> = lines.into_iter().collect();
        if !lines.is_empty() {
            self.pieces.push(Piece::Lines(lines));
        }
        self
    }

    /// Add text that the chain cuts.
    pub fn cut(mut self, text: MessageText) -> Self {
        self.pieces.push(Piece::Cut(text));
        self
    }

    /// Add words that print at the start of the next line. They are not part
    /// of the text.
    pub fn heading(mut self, words: Fixed) -> Self {
        self.pieces.push(Piece::Heading(words));
        self
    }

    /// Add lines that print here and are not part of the text at this place,
    /// such as a cause whose text the text of its failure does not end with.
    pub fn aside(mut self, chain: Chain) -> Self {
        self.pieces.push(Piece::Aside(chain));
        self
    }

    /// Add the text of a nested failure.
    pub fn append(mut self, chain: Chain) -> Self {
        self.pieces.extend(chain.pieces);
        self
    }
}

impl Message {
    /// Add the lines of a chain, each after an indent and before a line feed.
    ///
    /// The indent before a later line of the same lines is layout, so the
    /// redactor also matches a secret that crosses their line break as if the
    /// indent were not there. Between other lines of the text, a match reads
    /// the cut text or all that prints in its place: the line break, the lines
    /// beside the text, and the heading. A secret that spans the place hides
    /// all of it. Cut text before the first line of the text, or after its last
    /// line, stays there as text that does not print. Without a line, the text
    /// prints only the lines beside it.
    pub fn chain(self, chain: Chain) -> Self {
        let mut message = self;
        let mut between = Between::default();
        let mut printed = false;
        for piece in chain.pieces {
            match piece {
                Piece::Cut(text) => between.cut = between.cut.append(text),
                Piece::Heading(words) => between.heading = Some(words),
                Piece::Aside(chain) => between.asides.push(chain),
                Piece::Lines(lines) => {
                    let before = mem::take(&mut between);
                    message = if printed {
                        message.break_between(before)
                    } else {
                        message.start(before)
                    };
                    message = message.chain_lines(lines);
                    printed = true;
                }
            }
        }
        if printed {
            message = message.left_out_text(&between.cut).fixed(fixed!("\n"));
        }
        message.asides(between.asides)
    }

    /// Add what stands before the first line of the text.
    fn start(self, before: Between) -> Self {
        let message = self.asides(before.asides).fixed(fixed!("  "));
        before
            .heading
            .into_iter()
            .fold(message, Message::fixed)
            .left_out_text(&before.cut)
    }

    /// Add what stands between two lines of the text: the cut text, then all
    /// that prints in its place.
    fn break_between(self, between: Between) -> Self {
        let message = between
            .cut
            .parts()
            .iter()
            .fold(self, |message, part| match part {
                MessagePart::Input(text) => message.part(Part::Cut(text.clone())),
                part => message.left_out(left_out(part)),
            })
            .part(Part::BreakStart(fixed!("\n")))
            .asides(between.asides);
        match between.heading {
            Some(words) => message.fixed(fixed!("  ")).part(Part::BreakEnd(words)),
            None => message.part(Part::BreakEnd(fixed!("  "))),
        }
    }

    /// Add the lines of each chain.
    fn asides(self, chains: Vec<Chain>) -> Self {
        chains.into_iter().fold(self, Message::chain)
    }

    /// Add lines of the text, with a line break between two lines.
    fn chain_lines(self, lines: Vec<Message>) -> Self {
        lines
            .into_iter()
            .enumerate()
            .fold(self, |message, (index, line)| {
                let message = if index == 0 {
                    message
                } else {
                    message.fixed(fixed!("\n")).part(Part::Layout(fixed!("  ")))
                };
                message.append(line)
            })
    }

    /// Add each part of a text as text that does not print.
    fn left_out_text(self, text: &MessageText) -> Self {
        text.parts()
            .iter()
            .fold(self, |message, part| message.left_out(left_out(part)))
    }
}

#[cfg(test)]
#[path = "_tests_/chain_tests.rs"]
mod chain_tests;
