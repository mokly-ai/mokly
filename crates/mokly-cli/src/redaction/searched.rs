//! The texts of a message that the redactor searches, and the place of each
//! of their bytes in the held text: the text of every part as the part holds
//! it, the parts that do not print and Mokly's layout included. A match can
//! leave out the text of each of those parts, so each mix of them matches.

use std::ops::Range;

use mokly_model::escaped_input::Escape;
use mokly_publish::jumps::Jump;
use mokly_publish::redaction::SecretMatcher;

use super::message::{Message, Part};

/// One part of a message and its byte range in the held text.
pub(super) struct Span<'a> {
    pub(super) part: &'a Part,
    pub(super) range: Range<usize>,
}

/// A text that the redactor searches, and the place of each of its bytes in
/// the held text.
pub(super) struct Searched {
    text: String,
    pieces: Vec<Piece>,
    /// The text that a match can leave out: Mokly's layout, the parts that do
    /// not print, and one of the two spellings of a cut separator.
    jumps: Vec<Jump>,
    /// The runs of the text that are input, in order.
    input: Vec<Range<usize>>,
    /// The length of the held text.
    held_length: usize,
}

/// A run of a searched text that is not empty, and the bytes of the held text
/// that it shows.
struct Piece {
    searched: Range<usize>,
    held: Range<usize>,
    /// True when the run is the held bytes themselves. Otherwise the run is
    /// one character of an escaped value in its escaped form.
    same: bool,
}

/// How a searched text spells each escaped value.
#[derive(Clone, Copy)]
enum Form {
    /// The raw value, as the part holds it.
    Held,
    /// The escaped form, as the part prints it.
    Printed,
}

/// Return each part of the message with its byte range in the held text.
pub(super) fn spans(message: &Message) -> Vec<Span<'_>> {
    message
        .parts()
        .iter()
        .scan(0, |start, part| {
            let range = *start..*start + part.text().len();
            *start = range.end;
            Some(Span { part, range })
        })
        .collect()
}

/// Return the texts that the redactor searches, each with the text of every
/// part: the held text, and the same text with each escaped value in its
/// escaped form when the message holds one.
pub(super) fn searched_texts(spans: &[Span<'_>]) -> Vec<Searched> {
    let mut texts = vec![Searched::new(spans, Form::Held)];
    if spans.iter().any(|span| escaped(span.part).is_some()) {
        texts.push(Searched::new(spans, Form::Printed));
    }
    texts
}

/// Return the raw value and the escape of a part that holds an escaped value,
/// also when the part does not print.
fn escaped(part: &Part) -> Option<(&str, Escape)> {
    match part {
        Part::Escaped(value, escape) => Some((value, *escape)),
        Part::LeftOut(part) | Part::Cut(part) => escaped(part),
        _ => None,
    }
}

impl Searched {
    /// Build the text of one form from the parts of a message.
    fn new(spans: &[Span<'_>], form: Form) -> Self {
        let mut searched = Self {
            text: String::new(),
            pieces: Vec::new(),
            jumps: Vec::new(),
            input: Vec::new(),
            held_length: spans.last().map_or(0, |span| span.range.end),
        };
        let mut place = CutPlace::default();
        for span in spans {
            let start = searched.text.len();
            match (form, escaped(span.part)) {
                (Form::Printed, Some((value, escape))) => {
                    searched.push_printed(value, escape, span.range.start);
                }
                _ => {
                    searched.text.push_str(span.part.text());
                    searched.push(start..searched.text.len(), span.range.clone(), true);
                }
            }
            let range = start..searched.text.len();
            if range.is_empty() && !matches!(span.part, Part::BreakStart(_) | Part::BreakEnd(_)) {
                continue;
            }
            if span.part.is_input() {
                searched.input.push(range.clone());
            }
            searched.jumps.extend(place.jump(span.part, range));
        }
        searched
    }

    /// Add an escaped value in its escaped form, from `held` in the held
    /// text. Each run of characters that print as they are is one piece, and
    /// each other character is a piece of its own.
    fn push_printed(&mut self, value: &str, escape: Escape, held: usize) {
        let mut run = (self.text.len(), held);
        for (offset, character) in value.char_indices() {
            let start = self.text.len();
            escape.write(character, &mut self.text);
            if self.text.len() - start == character.len_utf8() && self.text.ends_with(character) {
                continue;
            }
            let at = held + offset;
            self.push(run.0..start, run.1..at, true);
            let end = at + character.len_utf8();
            self.push(start..self.text.len(), at..end, false);
            run = (self.text.len(), end);
        }
        self.push(run.0..self.text.len(), run.1..held + value.len(), true);
    }

    /// Add a piece that is not empty.
    fn push(&mut self, searched: Range<usize>, held: Range<usize>, same: bool) {
        if !searched.is_empty() {
            self.pieces.push(Piece {
                searched,
                held,
                same,
            });
        }
    }

    /// Return each occurrence of the secret in this text that reads input, as
    /// the range of the held text that it shows.
    pub(super) fn found(&self, secret: &SecretMatcher) -> impl Iterator<Item = Range<usize>> {
        secret
            .occurrences(&self.text, &self.jumps, &self.input)
            .into_iter()
            .map(|occurrence| self.held_range(&occurrence))
    }

    /// Return the range of the held text that an occurrence shows: from the
    /// held byte of its start to the held byte of its end, and each whole
    /// character of an escaped value that it touches. Each byte of this text
    /// is in a piece, so the fallback, the whole held text, is never taken.
    fn held_range(&self, occurrence: &Range<usize>) -> Range<usize> {
        let first = self
            .pieces
            .partition_point(|piece| piece.searched.end <= occurrence.start);
        let last = self
            .pieces
            .partition_point(|piece| piece.searched.end < occurrence.end);
        match (self.pieces.get(first), self.pieces.get(last)) {
            (Some(first), Some(last)) => {
                first.held_start(occurrence.start)..last.held_end(occurrence.end)
            }
            _ => 0..self.held_length,
        }
    }
}

impl Piece {
    /// Return the start in the held text of a range that starts at
    /// `position` in this piece: the same byte, or the start of the
    /// character that the piece shows.
    fn held_start(&self, position: usize) -> usize {
        if self.same {
            self.held.start + (position - self.searched.start)
        } else {
            self.held.start
        }
    }

    /// Return the end in the held text of a range that ends at `position` in
    /// this piece: the same byte, or the end of the character that the piece
    /// shows.
    fn held_end(&self, position: usize) -> usize {
        if self.same {
            self.held.start + (position - self.searched.start)
        } else {
            self.held.end
        }
    }
}

/// The start of the cut text of a place in a message, and the breaks that
/// started and did not end, while the parts go by.
#[derive(Default)]
struct CutPlace {
    start: Option<usize>,
    breaks: Vec<OpenBreak>,
}

/// A break that started: its start, and the start of the cut text before it.
struct OpenBreak {
    cut: Option<usize>,
    start: usize,
}

impl CutPlace {
    /// Return the jump of the next part, whose text is at `range`: over text
    /// that does not print and over layout, and between the cut text and the
    /// break after it. A part that prints ends the place.
    fn jump(&mut self, part: &Part, range: Range<usize>) -> Option<Jump> {
        match part {
            Part::Cut(_) => {
                self.start.get_or_insert(range.start);
                None
            }
            Part::LeftOut(_) => Some(Jump::Over(range)),
            Part::Layout(_) => {
                self.start = None;
                Some(Jump::Over(range))
            }
            Part::BreakStart(_) => {
                self.breaks.push(OpenBreak {
                    cut: self.start.take(),
                    start: range.start,
                });
                None
            }
            Part::BreakEnd(_) => {
                self.start = None;
                let open = self.breaks.pop()?;
                let printed = open.start..range.end;
                Some(match open.cut {
                    Some(cut) => Jump::OneOf {
                        first: cut..open.start,
                        second: printed,
                    },
                    None => Jump::Over(printed),
                })
            }
            _ => {
                self.start = None;
                None
            }
        }
    }
}
