//! Blocks of lines, such as the lines of each cause of the
//! `MOKLY_DIAGNOSTIC=1` cause chain, each line after an indent.

use mokly_model::fixed;
use mokly_model::message_text::{MessagePart, MessageText};

use super::message::Message;
use super::message_text::left_out;

/// The lines of one cause, and the text that the chain cuts after them.
pub struct Block {
    lines: Vec<Message>,
    /// The text after the last line that does not print there.
    cut: MessageText,
    /// Whether the text of the next block follows the cut text in the input.
    /// The next block then holds the nested cause of this block.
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

    /// Add the text that the chain cuts after the lines, and whether the text
    /// of the nested cause follows it.
    pub fn with_cut(self, cut: MessageText, nested: bool) -> Self {
        Self {
            cut,
            nested,
            ..self
        }
    }

    /// End the chain of causes at this block: no nested cause has a line, so
    /// the next block holds another failure.
    pub fn end_chain(&mut self) {
        self.nested = false;
    }
}

impl Message {
    /// Add blocks: each line after an indent, with a line feed after it. Each
    /// block has at least one line.
    ///
    /// The indent before a later line of a block is layout, so the redactor
    /// also matches a secret that crosses a line break of the block as if the
    /// indent were not there. The break before the block of a nested cause is
    /// layout that prints in place of the cut text, so the redactor also
    /// matches a secret that spans the cut text. Each other break between two
    /// blocks is fixed copy, so the redactor never joins those blocks without
    /// it.
    pub fn blocks(self, blocks: impl IntoIterator<Item = Block>) -> Self {
        let mut message = self;
        let mut joined = false;
        let mut blocks = blocks.into_iter().peekable();
        while let Some(block) = blocks.next() {
            for (index, line) in block.lines.into_iter().enumerate() {
                message = match index {
                    0 if joined => message,
                    0 => message.fixed(fixed!("  ")),
                    _ => message.fixed(fixed!("\n")).layout(fixed!("  ")),
                }
                .append(line);
            }
            joined = block.nested && blocks.peek().is_some();
            message = block
                .cut
                .parts()
                .iter()
                .fold(message, |message, part| match part {
                    MessagePart::Input(text) if joined => message.cut(text.clone()),
                    part => message.left_out(left_out(part)),
                });
            message = if joined {
                message.layout_break(fixed!("\n  "))
            } else {
                message.fixed(fixed!("\n"))
            };
        }
        message
    }
}

#[cfg(test)]
#[path = "_tests_/block_tests.rs"]
mod block_tests;
