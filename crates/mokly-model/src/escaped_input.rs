//! An input value that prints in an escaped form, such as the body of a JSON
//! string. The value stays raw, so a reader that hides secrets matches the
//! value itself. Only the writer escapes it.

use std::fmt::Display;

/// A value from outside Mokly's source code and the form in which it prints.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EscapedInput {
    value: String,
    escape: Escape,
}

/// How an escaped input value prints. Each form writes a control character
/// that it names no shorter escape for as `\u` and four lowercase hex digits.
/// An escape never writes `[`, `]`, or a space, so the tag rule of a reader
/// cuts the raw value and its escaped form in the same places.
#[derive(Clone, Copy, Debug, Eq, Hash, Ord, PartialEq, PartialOrd)]
pub enum Escape {
    /// Each control character escaped.
    Controls,
    /// Each quote and backslash after a backslash, and each control
    /// character escaped.
    QuotesAndControls,
    /// The body of a JSON string: each quote and backslash after a
    /// backslash, a line feed, a carriage return, a tab, a backspace, and a
    /// form feed as `\n`, `\r`, `\t`, `\b`, and `\f`, and each other control
    /// character escaped.
    Json,
}

impl EscapedInput {
    /// Hold the value, formatted at once, with the form in which it prints.
    pub fn new(value: impl Display, escape: Escape) -> Self {
        Self {
            value: value.to_string(),
            escape,
        }
    }

    /// Return the raw value, before any escape.
    pub fn value(&self) -> &str {
        &self.value
    }

    /// Return the form in which the value prints.
    pub fn escape(&self) -> Escape {
        self.escape
    }

    /// Return the value in its escaped form.
    pub fn printed(&self) -> String {
        let mut output = String::with_capacity(self.value.len());
        for character in self.value.chars() {
            self.escape.write(character, &mut output);
        }
        output
    }

    /// Return the capacity of the value in bytes: the size of its own heap
    /// allocation.
    pub fn capacity(&self) -> usize {
        self.value.capacity()
    }
}

impl Escape {
    /// Write the character in this form: escaped, or unchanged.
    pub fn write(self, character: char, output: &mut String) {
        match (self, character) {
            (Self::QuotesAndControls | Self::Json, '"' | '\\') => {
                output.push('\\');
                output.push(character);
            }
            (Self::Json, '\n') => output.push_str("\\n"),
            (Self::Json, '\r') => output.push_str("\\r"),
            (Self::Json, '\t') => output.push_str("\\t"),
            (Self::Json, '\u{8}') => output.push_str("\\b"),
            (Self::Json, '\u{c}') => output.push_str("\\f"),
            (_, character) if character.is_control() => {
                output.push_str(&format!("\\u{:04x}", u32::from(character)));
            }
            (_, character) => output.push(character),
        }
    }
}

#[cfg(test)]
#[path = "_tests_/escaped_input_tests.rs"]
mod escaped_input_tests;
