//! The parts of one terminal message: fixed copy, computed values, and input
//! from outside Mokly.

use std::fmt::Display;
use std::net::SocketAddr;

/// The text of one terminal message: Mokly's fixed copy, the values that
/// Mokly computes, and input from outside Mokly.
#[derive(Clone, Default)]
pub struct Message {
    parts: Vec<Part>,
}

/// One part of a message. Its kind tells the redactor what to do with its
/// text. Only the redaction module reads the parts.
#[derive(Clone)]
pub(super) enum Part {
    /// Copy from Mokly's source code. Never redacted, never escaped.
    Fixed(&'static str),
    /// A value that Mokly formats. Never redacted, never escaped.
    Computed(String),
    /// Text from outside Mokly. Redacted, and each control character escaped.
    Input(String),
    /// Input whose line feeds are structural. Redacted, and each control
    /// character other than the line feed escaped.
    InputLines(String),
}

impl Message {
    /// Start a message with no parts.
    pub fn new() -> Self {
        Self::default()
    }

    /// Add copy from Mokly's source code, which prints unchanged.
    pub fn fixed(mut self, text: &'static str) -> Self {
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

    /// Add the parts of another message after the parts of this one.
    pub fn append(mut self, other: Message) -> Self {
        self.parts.extend(other.parts);
        self
    }

    /// Return true when no part has text.
    pub fn is_empty(&self) -> bool {
        self.parts.iter().all(|part| part.text().is_empty())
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
            Self::Fixed(text) => text,
            Self::Computed(text) | Self::Input(text) | Self::InputLines(text) => text,
        }
    }

    /// Return true when the redactor hides each secret that reaches into the
    /// part.
    pub(super) fn is_input(&self) -> bool {
        matches!(self, Self::Input(_) | Self::InputLines(_))
    }

    /// Return true when the redactor escapes the character in this part.
    pub(super) fn escapes(&self, character: char) -> bool {
        match self {
            Self::Fixed(_) | Self::Computed(_) => false,
            Self::Input(_) => character.is_control(),
            Self::InputLines(_) => character.is_control() && character != '\n',
        }
    }
}

/// A message of one fixed part.
impl From<&'static str> for Message {
    fn from(text: &'static str) -> Self {
        Self::new().fixed(text)
    }
}

/// A value that Mokly computes, such as a count, a duration, or an address.
/// Its text holds no text from outside Mokly, so the redactor never
/// changes it.
pub trait Computed: Display {}

/// Implements [`Computed`] for the integer primitives. The text of an integer
/// is a sign and digits that Mokly formats, so it cannot carry the text of a
/// secret, whatever the source of the number.
macro_rules! computed_integers {
    ($($integer:ty),*) => {
        $(impl Computed for $integer {})*
    };
}

computed_integers!(
    u8, u16, u32, u64, u128, usize, i8, i16, i32, i64, i128, isize
);

/// The text of a socket address is an IP address and a port that the
/// standard library writes from numbers: decimal and hex digits, dots,
/// colons, brackets, and a numeric IPv6 scope. It holds no text from outside
/// Mokly.
impl Computed for SocketAddr {}
