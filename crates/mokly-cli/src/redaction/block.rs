//! A block of lines of one input, such as the lines of one cause of the
//! `MOKLY_DIAGNOSTIC=1` cause chain, each line after an indent.

use mokly_model::fixed;
use mokly_model::fixed::Fixed;

use super::message::Message;

impl Message {
    /// Add a block: each line after the indent, with a line feed after it.
    /// The indent before the first line is fixed copy, so the redactor never
    /// joins two blocks without it. The indent before each later line is
    /// layout, so the redactor also matches a secret that crosses a line
    /// break of the block as if the indent were not there.
    pub fn block(self, indent: Fixed, lines: impl IntoIterator<Item = Message>) -> Self {
        lines
            .into_iter()
            .enumerate()
            .fold(self, |message, (index, line)| {
                let message = if index == 0 {
                    message.fixed(indent)
                } else {
                    message.layout(indent)
                };
                message.append(line).fixed(fixed!("\n"))
            })
    }
}

#[cfg(test)]
#[path = "_tests_/block_tests.rs"]
mod block_tests;
