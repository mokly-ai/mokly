//! Blocks of lines, such as the lines of each cause of the
//! `MOKLY_DIAGNOSTIC=1` cause chain, each line after an indent.

use std::mem;

use mokly_model::fixed;
use mokly_model::message_text::{MessagePart, MessageText};

use super::message::Message;
use super::message_text::left_out;

/// One cause: its lines, and the text that the chain cuts after them. A cause
/// that prints nothing of its own has no line.
pub struct Block {
    lines: Vec<Message>,
    /// The text after the last line, or the whole text without a line. It does
    /// not print.
    cut: MessageText,
    /// Whether the text of the nested cause follows the cut text. The next
    /// block then holds that cause.
    nested: bool,
}

impl Block {
    /// Start a block of lines with nothing cut after them.
    pub fn new(lines: impl IntoIterator<Item = Message>) -> Self {
        Self {
            lines: lines.into_iter().collect(),
            cut: MessageText::new(),
            nested: false,
        }
    }

    /// Set the text that the chain cuts after the lines, and whether the text
    /// of the nested cause follows it.
    pub fn with_cut(self, cut: MessageText, nested: bool) -> Self {
        Self {
            cut,
            nested,
            ..self
        }
    }
}

impl Message {
    /// Add blocks: each line after an indent, with a line feed after it.
    ///
    /// The indent before a later line of a block is layout, so the redactor
    /// also matches a secret that crosses a line break of the block as if the
    /// indent were not there. The break before the lines of a nested cause is
    /// layout that prints in place of the text cut since the line before it,
    /// so the redactor also matches a secret that spans the cut text. Cut text
    /// before the first line of a chain, or after its last line, stays there
    /// as text that does not print. The break between two chains is fixed
    /// copy, so the redactor never joins two chains without it.
    pub fn blocks(self, blocks: impl IntoIterator<Item = Block>) -> Self {
        let mut message = self;
        let mut cut = MessageText::new();
        let mut printed = false;
        let mut nested = false;
        for block in blocks {
            if !nested {
                message = message.end_chain(mem::take(&mut cut), printed);
                printed = false;
            }
            nested = block.nested;
            if block.lines.is_empty() {
                cut = cut.append(block.cut);
                continue;
            }
            let before = mem::replace(&mut cut, block.cut);
            message = if printed {
                message.cut_break(&before)
            } else {
                message.fixed(fixed!("  ")).left_out_text(&before)
            };
            message = message.block_lines(block.lines);
            printed = true;
        }
        message.end_chain(cut, printed)
    }

    /// Add the lines of a block, with a line break between two lines.
    fn block_lines(self, lines: Vec<Message>) -> Self {
        lines
            .into_iter()
            .enumerate()
            .fold(self, |message, (index, line)| {
                let message = if index == 0 {
                    message
                } else {
                    message.fixed(fixed!("\n")).layout(fixed!("  "))
                };
                message.append(line)
            })
    }

    /// End a chain that printed a line: add the text cut after its last line,
    /// then the line feed. A chain that printed no line adds nothing.
    fn end_chain(self, cut: MessageText, printed: bool) -> Self {
        if printed {
            self.left_out_text(&cut).fixed(fixed!("\n"))
        } else {
            self
        }
    }

    /// Add the text cut between two causes, and the break that prints in its
    /// place.
    fn cut_break(self, cut: &MessageText) -> Self {
        cut.parts()
            .iter()
            .fold(self, |message, part| match part {
                MessagePart::Input(text) => message.cut(text.clone()),
                part => message.left_out(left_out(part)),
            })
            .layout_break(fixed!("\n  "))
    }

    /// Add each part of a text as text that does not print.
    fn left_out_text(self, text: &MessageText) -> Self {
        text.parts()
            .iter()
            .fold(self, |message, part| message.left_out(left_out(part)))
    }
}

#[cfg(test)]
#[path = "_tests_/block_tests.rs"]
mod block_tests;
