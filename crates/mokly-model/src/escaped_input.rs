//! An input value that prints in an escaped form, such as the body of a JSON
//! string. The value stays raw, so a reader that hides secrets matches the
//! value itself. Only the writer escapes it.

use std::fmt::Display;

use crate::native_path::Unit;

/// A value from outside Mokly's source code and the form in which it prints.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EscapedInput {
    value: String,
    escape: Escape,
}

/// How an escaped input value prints. Each form writes each character on its
/// own, so each piece of a value prints as the same piece of its escaped form.
#[derive(Clone, Copy, Debug, Eq, Hash, Ord, PartialEq, PartialOrd)]
pub enum Escape {
    /// Each control character as `\u` and four lowercase hex digits.
    Controls,
    /// Each quote and backslash after a backslash, and each control
    /// character as `\u` and four lowercase hex digits.
    QuotesAndControls,
    /// The body of a JSON string: each quote and backslash after a
    /// backslash, a line feed, a carriage return, a tab, a backspace, and a
    /// form feed as `\n`, `\r`, `\t`, `\b`, and `\f`, and each other control
    /// character as `\u` and four lowercase hex digits.
    Json,
    /// The body of a JSON string as `serde_json` writes it: as
    /// [`Escape::Json`], but each control character from U+007F to U+009F
    /// stays as it is.
    JsonValue,
    /// The body of a string in Rust's `Debug` form, as `{value:?}` writes it:
    /// each character as `char::escape_debug` writes it, except the single
    /// quote, which stays as it is. A tab is `\t`, and U+007F is `\u{7f}`.
    Debug,
    /// An attribute value between double quotes, on one line: each white
    /// space character as a space, each double quote as `&quot;`, and each
    /// other control character as `\u` and four lowercase hex digits.
    Attribute,
    /// The body of a `$'…'` string of Bash: each single quote and backslash
    /// after a backslash, and each control character as `\x` and two
    /// uppercase hex digits for each byte of its UTF-8 form.
    DollarQuoted,
    /// The U+FFFD that stands for units of a native path that are not
    /// Unicode, as those units.
    Unit(Unit),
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
            (Self::Debug, '\'') => output.push(character),
            (Self::Debug, character) => output.extend(character.escape_debug()),
            (Self::Attribute, character) if character.is_whitespace() => output.push(' '),
            (Self::Attribute, '"') => output.push_str("&quot;"),
            (Self::DollarQuoted, '\'' | '\\') => {
                output.push('\\');
                output.push(character);
            }
            (Self::DollarQuoted, character) if character.is_control() => {
                for byte in character.encode_utf8(&mut [0; 4]).bytes() {
                    output.push_str(&format!("\\x{byte:02X}"));
                }
            }
            (Self::Unit(unit), _) => output.push_str(&unit.to_string()),
            (Self::QuotesAndControls | Self::Json | Self::JsonValue, '"' | '\\') => {
                output.push('\\');
                output.push(character);
            }
            (Self::Json | Self::JsonValue, '\n') => output.push_str("\\n"),
            (Self::Json | Self::JsonValue, '\r') => output.push_str("\\r"),
            (Self::Json | Self::JsonValue, '\t') => output.push_str("\\t"),
            (Self::Json | Self::JsonValue, '\u{8}') => output.push_str("\\b"),
            (Self::Json | Self::JsonValue, '\u{c}') => output.push_str("\\f"),
            (Self::JsonValue, '\u{7f}'..='\u{9f}') => output.push(character),
            (_, character) if character.is_control() => {
                output.push_str(&format!("\\u{:04x}", u32::from(character)));
            }
            (_, character) => output.push(character),
        }
    }

    /// Write the character as a terminal prints it: in this form, and each
    /// control character that the form keeps as `\u` and four lowercase hex
    /// digits, as a terminal prints a control character of other input.
    pub fn write_for_terminal(self, character: char, output: &mut String) {
        match self {
            Self::JsonValue if character.is_control() => Self::Json.write(character, output),
            _ => self.write(character, output),
        }
    }
}

#[cfg(test)]
#[path = "_tests_/escaped_input_tests.rs"]
mod escaped_input_tests;
