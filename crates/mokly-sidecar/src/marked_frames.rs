//! Project code can write to the standard output of a sidecar at any time, such as the logger of a
//! module of `NODE_OPTIONS`. A mark at the start of each frame tells this text from a frame.

use std::io;
use std::sync::Arc;

use mokly_model::message_text::MessageText;

use crate::process_io::FrameInput;
use crate::workers::Diagnostics;

/// The record separator, which JSON holds only in its escaped form.
const MARK: u8 = 0x1e;
/// The most text that one diagnostic takes.
const PIECE: usize = 65_536;

/// The frames of an output, without their marks. Each line of other text becomes a diagnostic.
pub(super) struct MarkedFrames {
    input: Box<dyn FrameInput>,
    diagnostics: Arc<dyn Diagnostics>,
    /// Whether the next byte belongs to a frame.
    frame: bool,
    text: Vec<u8>,
}

impl MarkedFrames {
    pub(super) fn new(input: Box<dyn FrameInput>, diagnostics: Arc<dyn Diagnostics>) -> Self {
        Self {
            input,
            diagnostics,
            frame: false,
            text: Vec::new(),
        }
    }

    /// Move the frames of `chunk` to its start, and return their length.
    fn keep_frames(&mut self, chunk: &mut [u8]) -> usize {
        let (mut read, mut kept) = (0, 0);
        while read < chunk.len() {
            let rest = &chunk[read..];
            if self.frame {
                let end = rest.iter().position(|byte| *byte == b'\n');
                let length = end.map_or(rest.len(), |end| end + 1);
                self.frame = end.is_none();
                chunk.copy_within(read..read + length, kept);
                kept += length;
                read += length;
                continue;
            }
            let end = (rest.iter().position(|byte| [MARK, b'\n'].contains(byte)))
                .unwrap_or(rest.len())
                .min(PIECE - self.text.len());
            self.text.extend_from_slice(&rest[..end]);
            read += end;
            match chunk.get(read) {
                None if self.text.len() < PIECE => break,
                Some(byte) if [MARK, b'\n'].contains(byte) => {
                    self.frame = *byte == MARK;
                    read += 1;
                }
                _ => {}
            }
            self.emit();
        }
        kept
    }

    fn emit(&mut self) {
        if !self.text.is_empty() {
            let text = String::from_utf8_lossy(&self.text);
            self.diagnostics.emit(&MessageText::new().input(&text));
            self.text.clear();
        }
    }
}

impl FrameInput for MarkedFrames {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        loop {
            let size = self.input.read(buffer)?;
            if size == 0 {
                self.emit();
                return Ok(0);
            }
            let kept = self.keep_frames(&mut buffer[..size]);
            if kept > 0 {
                return Ok(kept);
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/marked_frames_tests.rs"]
mod marked_frames_tests;
