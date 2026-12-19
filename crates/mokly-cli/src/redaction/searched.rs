//! The texts of a message that the redactor searches, and the place of each
//! of their bytes in the held text: the text of every part as the part holds
//! it, the parts that do not print and Mokly's layout included.

use std::ops::Range;

use mokly_model::escaped_input::Escape;
use mokly_publish::redaction::SecretMatcher;

use super::message::{Message, Part};

/// One part of a message and its byte range in the held text.
pub(super) struct Span<'a> {
    pub(super) part: &'a Part,
    pub(super) range: Range<usize>,
}

/// A text that the redactor searches, and the place of each of its bytes in
/// the held text.
#[derive(PartialEq, Eq)]
pub(super) struct Searched {
    text: String,
    pieces: Vec<Piece>,
    /// The length of the held text.
    held_length: usize,
}

/// A run of a searched text that is not empty, the bytes of the held text that
/// it shows, and whether they are input.
#[derive(PartialEq, Eq)]
struct Piece {
    searched: Range<usize>,
    held: Range<usize>,
    /// True when the run is the held bytes themselves. Otherwise the run is
    /// one character of an escaped value in its escaped form.
    same: bool,
    input: bool,
}

/// Which text of the message a searched text holds.
#[derive(Clone, Copy)]
enum Form {
    /// The text of every part, as the part holds it.
    Held,
    /// The text of each part that prints, as the part holds it.
    Kept,
    /// The text of each part that prints, with each escaped value in its
    /// escaped form.
    Printed,
}

/// Whether a searched text holds Mokly's layout.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Layout {
    /// The text holds the layout, as the message prints it.
    With,
    /// The text leaves the layout out, so a secret that the layout splits
    /// matches.
    Without,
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

/// Return the texts that the redactor searches: the held text, the kept text
/// of the parts that print, and the printed text, each with Mokly's layout
/// and without it. A text that equals an earlier text, with the same place
/// for each byte, gives the same hidden ranges, so it is left out.
pub(super) fn searched_texts(spans: &[Span<'_>]) -> Vec<Searched> {
    let mut texts: Vec<Searched> = Vec::with_capacity(6);
    for form in [Form::Held, Form::Kept, Form::Printed] {
        for layout in [Layout::With, Layout::Without] {
            let text = Searched::new(spans, form, layout);
            if !texts.contains(&text) {
                texts.push(text);
            }
        }
    }
    texts
}

impl Searched {
    /// Build the text of one form from the parts of a message, with or
    /// without Mokly's layout.
    fn new(spans: &[Span<'_>], form: Form, layout: Layout) -> Self {
        let mut searched = Self {
            text: String::new(),
            pieces: Vec::new(),
            held_length: spans.last().map_or(0, |span| span.range.end),
        };
        for span in spans {
            match (form, span.part) {
                (Form::Kept | Form::Printed, part) if !part.prints() => {}
                (_, Part::Layout(_)) if layout == Layout::Without => {}
                (Form::Printed, Part::Escaped(value, escape)) => {
                    searched.push_printed(value, *escape, span.range.start);
                }
                (_, part) => {
                    let start = searched.text.len();
                    searched.text.push_str(part.text());
                    let range = start..searched.text.len();
                    searched.push(range, span.range.clone(), true, part.is_input());
                }
            }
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
            self.push(run.0..start, run.1..at, true, true);
            let end = at + character.len_utf8();
            self.push(start..self.text.len(), at..end, false, true);
            run = (self.text.len(), end);
        }
        self.push(
            run.0..self.text.len(),
            run.1..held + value.len(),
            true,
            true,
        );
    }

    /// Add a piece that is not empty.
    fn push(&mut self, searched: Range<usize>, held: Range<usize>, same: bool, input: bool) {
        if !searched.is_empty() {
            self.pieces.push(Piece {
                searched,
                held,
                same,
                input,
            });
        }
    }

    /// Return each occurrence of the secret in this text that overlaps input,
    /// as the range of the held text that it shows.
    pub(super) fn found(&self, secret: &SecretMatcher) -> impl Iterator<Item = Range<usize>> {
        secret
            .occurrences(&self.text)
            .into_iter()
            .filter(|occurrence| self.reaches_input(occurrence))
            .map(|occurrence| self.held_range(&occurrence))
    }

    /// Return true when the occurrence overlaps an input piece. A binary
    /// search finds the first piece that the occurrence overlaps, and each
    /// piece holds at least one byte of the occurrence, so an occurrence costs
    /// a few checks.
    fn reaches_input(&self, occurrence: &Range<usize>) -> bool {
        let first = self
            .pieces
            .partition_point(|piece| piece.searched.end <= occurrence.start);
        self.pieces
            .iter()
            .skip(first)
            .take_while(|piece| piece.searched.start < occurrence.end)
            .any(|piece| piece.input)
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
