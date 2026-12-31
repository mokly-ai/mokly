//! The parts of one terminal message: fixed copy, computed values, and input
//! from outside Mokly. Fixed copy is a string literal compiled into the
//! binary, which only the [`fixed!`](mokly_model::fixed!) macro builds.

use std::fmt::{self, Display};

use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;

use super::computed::Computed;

/// The text of one terminal message: Mokly's fixed copy, the values that
/// Mokly computes, and input from outside Mokly.
///
/// Two messages are equal when their parts have the same kinds and texts. Two
/// equal printed texts can come from different parts, so a caller that prints
/// each text once compares [`Message::printed_key`].
#[derive(Clone, Default, PartialEq, Eq)]
pub struct Message {
    parts: Vec<Part>,
}

/// How a diagnostic prints line feeds: as line breaks of a block, or on one
/// line, escaped as the redactor escapes a control character of input.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum LineFeeds {
    /// Print each line feed as a line break.
    Keep,
    /// Print each line feed as the text `\u000a`, after the redactor matches
    /// the line feed itself.
    Escape,
}

/// One part of a message. Its kind tells the redactor what to do with its
/// text. Only the redaction module reads the parts.
#[derive(Clone, PartialEq, Eq)]
pub(super) enum Part {
    /// A string literal compiled into the binary, such as Mokly's copy. Only
    /// the [`fixed!`](mokly_model::fixed!) macro builds it. Never escaped,
    /// and hidden only inside a secret that also reaches into input.
    Fixed(Fixed),
    /// A value that Mokly formats. Never redacted, never escaped.
    Computed(String),
    /// Text from outside Mokly. Redacted, and each control character escaped.
    Input(String),
    /// Input whose line feeds are structural. Redacted, and each control
    /// character other than the line feed escaped.
    InputLines(String),
    /// A line feed of Mokly's layout in a message that prints on one line.
    /// Its text is the line feed itself, so the redactor finds a secret that
    /// spans it. The redactor writes it as the text `\u000a`, and hides it
    /// only inside a secret that also reaches into input.
    EscapedLineFeed,
    /// A value of another Mokly crate that prints in an escaped form, such as
    /// the body of a JSON string. Its text is the raw value, so the redactor
    /// matches the value itself. Redacted, and each character written in the
    /// escaped form.
    Escaped(String, Escape),
    /// Text that does not print, such as a crate tag that the line leaves
    /// out. Its text keeps its place in the joined text, so the redactor
    /// matches a secret that spans it, as the kind of the part in it.
    LeftOut(Box<Part>),
    /// Mokly's layout inside one input: the indent of a later line of a cause,
    /// or a mark of the quoted form of a native path. Only the
    /// [`fixed!`](mokly_model::fixed!) macro builds it. It prints and hides as fixed text does, and a match reads
    /// it or leaves it out, so a secret that it splits matches.
    Layout(Fixed),
    /// Text of a failure that the message cuts, such as `: ` between two lines
    /// of the cause chain. It does not print, and a match reads it as the kind
    /// of the part in it. The text from the next [`Part::BreakStart`] to its
    /// [`Part::BreakEnd`] prints in its place.
    Cut(Box<Part>),
    /// The start of a break: all that prints in the place of cut text, such
    /// as between two lines of the text of a failure. It prints and hides as
    /// fixed text does, and it can be empty. A match reads the break or the
    /// cut text before it, never both. Without cut text, a match reads the
    /// break or leaves it out. A break can hold other breaks.
    BreakStart(Fixed),
    /// The end of the last break that started. It prints and hides as fixed
    /// text does, and it can be empty.
    BreakEnd(Fixed),
}

impl Message {
    /// Start a message with no parts.
    pub fn new() -> Self {
        Self::default()
    }

    /// Add fixed text: a string literal compiled into the binary, such as
    /// Mokly's copy, which only the [`fixed!`](mokly_model::fixed!) macro
    /// builds. No runtime text reaches it, so it prints unchanged. A value
    /// that is not a literal at the call site prints through
    /// [`Message::computed`] with a proof, or through [`Message::input`].
    pub fn fixed(mut self, text: Fixed) -> Self {
        self.parts.push(Part::Fixed(text));
        self
    }

    /// Add a value that Mokly computes. The value is formatted at once and
    /// prints unchanged.
    pub fn computed(mut self, value: impl Computed) -> Self {
        self.parts.push(Part::Computed(value.to_string()));
        self
    }

    /// Add text from outside Mokly. The redactor hides each secret in it and
    /// escapes each of its control characters.
    pub fn input(mut self, text: impl Display) -> Self {
        self.parts.push(Part::Input(text.to_string()));
        self
    }

    /// Add text from outside Mokly whose line feeds are structural. The
    /// redactor hides each secret in it, keeps its line feeds, and escapes
    /// its other control characters.
    pub fn input_lines(mut self, text: impl Display) -> Self {
        self.parts.push(Part::InputLines(text.to_string()));
        self
    }

    /// Add text from outside Mokly with the line feeds of the layout: as
    /// [`Message::input_lines`] for [`LineFeeds::Keep`], and as
    /// [`Message::input`] for [`LineFeeds::Escape`].
    pub fn input_with(self, text: impl Display, feeds: LineFeeds) -> Self {
        match feeds {
            LineFeeds::Keep => self.input_lines(text),
            LineFeeds::Escape => self.input(text),
        }
    }

    /// Add a line break of Mokly's layout. For [`LineFeeds::Escape`] it
    /// prints as the text `\u000a`, so the message stays on one line. The
    /// redactor matches the line feed itself before it escapes it, so a
    /// secret that spans the line feed and input stays hidden.
    pub fn line_feed(mut self, feeds: LineFeeds) -> Self {
        match feeds {
            LineFeeds::Keep => self.fixed(fixed!("\n")),
            LineFeeds::Escape => {
                self.parts.push(Part::EscapedLineFeed);
                self
            }
        }
    }

    /// Add text from outside Mokly that prints in an escaped form, such as a
    /// value in Rust's `Debug` form. The redactor hides each secret in the
    /// raw value, then writes the value in the escaped form in each layout.
    pub fn escaped_input(mut self, value: &str, escape: Escape) -> Self {
        self.parts.push(Part::Escaped(value.to_owned(), escape));
        self
    }

    /// Add a part. Only [`Message::chain`], [`Message::in_place_of`], and
    /// [`Message::native_path`] add layout, cut text, and breaks.
    pub(super) fn part(mut self, part: Part) -> Self {
        self.parts.push(part);
        self
    }

    /// Add text that does not print. The redactor matches it with the text
    /// around it, as the kind of the part in it.
    pub(super) fn left_out(mut self, part: Part) -> Self {
        let part = match part {
            Part::LeftOut(part) => *part,
            part => part,
        };
        self.parts.push(Part::LeftOut(Box::new(part)));
        self
    }

    /// Add the parts of another message after the parts of this one.
    pub fn append(mut self, other: Message) -> Self {
        self.parts.extend(other.parts);
        self
    }

    /// Return true when no part that prints has text.
    pub fn is_empty(&self) -> bool {
        self.printed_parts().all(|part| part.text().is_empty())
    }

    /// Return the last character of the joined text of the parts that print.
    /// A caller can choose fixed copy by it, such as the punctuation before a
    /// hint. The text itself still prints only through the redactor.
    pub fn last_char(&self) -> Option<char> {
        self.printed_parts()
            .rev()
            .find_map(|part| part.text().chars().next_back())
    }

    /// Return the parts that print, in order.
    fn printed_parts(&self) -> impl DoubleEndedIterator<Item = &Part> {
        self.parts.iter().filter(|part| part.prints())
    }

    /// Return the parts in order.
    pub(super) fn parts(&self) -> &[Part] {
        &self.parts
    }
}

impl Part {
    /// Return the text of the part.
    pub(super) fn text(&self) -> &str {
        match self {
            Self::Fixed(text) | Self::Layout(text) => text.as_str(),
            Self::BreakStart(text) | Self::BreakEnd(text) => text.as_str(),
            Self::Computed(text)
            | Self::Input(text)
            | Self::InputLines(text)
            | Self::Escaped(text, _) => text,
            Self::EscapedLineFeed => "\n",
            Self::LeftOut(part) | Self::Cut(part) => part.text(),
        }
    }

    /// Return true when the part prints its text.
    pub(super) fn prints(&self) -> bool {
        !matches!(self, Self::LeftOut(_) | Self::Cut(_))
    }

    /// Return true when the redactor hides each secret that reaches into the
    /// part.
    pub(super) fn is_input(&self) -> bool {
        match self {
            Self::Input(_) | Self::InputLines(_) | Self::Escaped(..) => true,
            Self::LeftOut(part) | Self::Cut(part) => part.is_input(),
            Self::Fixed(_)
            | Self::Computed(_)
            | Self::EscapedLineFeed
            | Self::Layout(_)
            | Self::BreakStart(_)
            | Self::BreakEnd(_) => false,
        }
    }

    /// Write one character of the part's text as the redactor prints it.
    /// Fixed text, layout, and computed text are unchanged. Input escapes
    /// each control character, input lines keep their line feeds, an escaped
    /// value takes its own form with each of its control characters escaped,
    /// and text that does not print writes nothing.
    pub(super) fn write(&self, character: char, output: &mut String) {
        match self {
            Self::Fixed(_)
            | Self::Computed(_)
            | Self::Layout(_)
            | Self::BreakStart(_)
            | Self::BreakEnd(_) => {
                output.push(character);
            }
            Self::InputLines(_) if character == '\n' => output.push(character),
            Self::Input(_) | Self::InputLines(_) | Self::EscapedLineFeed => {
                Escape::Controls.write(character, output);
            }
            Self::Escaped(_, escape) => escape.write_for_terminal(character, output),
            Self::LeftOut(_) | Self::Cut(_) => {}
        }
    }
}

/// Prints the kind of each part, with the text of fixed and computed parts
/// only, such as `Message([Fixed("base "), Input(..)])`. A debug print never
/// shows input.
impl fmt::Debug for Message {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_tuple("Message").field(&self.parts).finish()
    }
}

impl fmt::Debug for Part {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Fixed(text) => formatter.debug_tuple("Fixed").field(text).finish(),
            Self::Computed(text) => formatter.debug_tuple("Computed").field(text).finish(),
            Self::Input(_) => formatter.write_str("Input(..)"),
            Self::InputLines(_) => formatter.write_str("InputLines(..)"),
            Self::EscapedLineFeed => formatter.write_str("EscapedLineFeed"),
            Self::Escaped(..) => formatter.write_str("Escaped(..)"),
            Self::LeftOut(part) => formatter.debug_tuple("LeftOut").field(part).finish(),
            Self::Layout(text) => formatter.debug_tuple("Layout").field(text).finish(),
            Self::Cut(part) => formatter.debug_tuple("Cut").field(part).finish(),
            Self::BreakStart(text) => formatter.debug_tuple("BreakStart").field(text).finish(),
            Self::BreakEnd(text) => formatter.debug_tuple("BreakEnd").field(text).finish(),
        }
    }
}

/// A message of one fixed part.
impl From<Fixed> for Message {
    fn from(text: Fixed) -> Self {
        Self::new().fixed(text)
    }
}
