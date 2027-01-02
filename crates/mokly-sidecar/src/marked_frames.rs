//! Project code can write to the standard output of a sidecar at any time, such as the logger of a
//! module of `NODE_OPTIONS`. A mark at the start of each frame tells this text from a frame.

use std::collections::VecDeque;
use std::io::{self, Read};
use std::sync::Arc;

use mokly_model::message_text::MessageText;
use serde_json::Value;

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
    /// Whether the answer to `hello` came.
    greeted: bool,
    /// The answer of a sidecar that writes no marks, for the version check.
    unmarked: VecDeque<u8>,
}

impl MarkedFrames {
    pub(super) fn new(input: Box<dyn FrameInput>, diagnostics: Arc<dyn Diagnostics>) -> Self {
        Self {
            input,
            diagnostics,
            frame: false,
            text: Vec::new(),
            greeted: false,
            unmarked: VecDeque::new(),
        }
    }

    /// Move the frames of `chunk` to its start, and return their length.
    fn keep_frames(&mut self, chunk: &mut [u8]) -> usize {
        let (mut read, mut kept) = (0, 0);
        while read < chunk.len() {
            let rest = &chunk[read..];
            if self.frame {
                // Most parts of a large frame have no end, and `contains` is fast.
                let end = if rest.contains(&b'\n') {
                    rest.iter().position(|byte| *byte == b'\n')
                } else {
                    None
                };
                let length = end.map_or(rest.len(), |end| end + 1);
                self.frame = end.is_none();
                if read != kept {
                    chunk.copy_within(read..read + length, kept);
                }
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
                    if !self.frame && !self.greeted && is_hello(&self.text) {
                        self.unmarked.extend(self.text.drain(..).chain(*b"\n"));
                        self.greeted = true;
                    }
                    self.greeted |= self.frame;
                }
                _ => {}
            }
            self.emit();
        }
        kept
    }

    /// Give the text to the diagnostics, and keep the start of a character that the limit cuts.
    fn emit(&mut self) {
        let rest = match std::str::from_utf8(&self.text) {
            Err(error) if self.text.len() == PIECE && error.error_len().is_none() => {
                self.text.split_off(error.valid_up_to())
            }
            _ => Vec::new(),
        };
        if !self.text.is_empty() {
            let text = String::from_utf8_lossy(&self.text);
            self.diagnostics.emit(&MessageText::new().input(&text));
        }
        self.text = rest;
    }
}

/// Whether a line is the answer of a sidecar to the first request, without a mark.
fn is_hello(line: &[u8]) -> bool {
    serde_json::from_slice::<Value>(line)
        .is_ok_and(|frame| frame["id"] == 0 && frame["result"]["version"].is_string())
}

impl FrameInput for MarkedFrames {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        loop {
            if !self.unmarked.is_empty() {
                return self.unmarked.read(buffer);
            }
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
