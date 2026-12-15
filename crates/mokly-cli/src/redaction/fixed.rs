//! Fixed text: a string literal of Mokly's source code, compiled into the
//! binary.
//!
//! Only the [`fixed!`](crate::fixed) macro builds a [`Fixed`], and the macro
//! takes a string literal only. A value that is not a literal at the call
//! site, such as a constant of another crate or a version from the build
//! environment, cannot become fixed text. It prints through a
//! [`Computed`](super::Computed) newtype whose doc comment proves that its
//! text holds no input, or as input.

use std::fmt;

/// A string literal compiled into the binary, such as Mokly's copy, a code, a
/// glyph, or an ANSI sequence. Only the [`fixed!`](crate::fixed) macro builds
/// one, from a string literal, so no runtime text reaches it. The redactor
/// copies it unchanged: it never hides or escapes its text.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Fixed(&'static str);

impl Fixed {
    /// Wrap the string literal of a [`fixed!`](crate::fixed) call. Only that
    /// macro calls it. A call from any other place could make runtime text
    /// fixed, and the redactor then prints a secret in it unchanged.
    #[doc(hidden)]
    pub const fn only_for_fixed_macro(literal: &'static str) -> Self {
        Self(literal)
    }

    /// Return the literal.
    pub const fn as_str(&self) -> &'static str {
        self.0
    }
}

/// Writes the literal as `Display` writes a string, such as in the message of
/// an error type.
impl fmt::Display for Fixed {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Display::fmt(self.0, formatter)
    }
}

/// Prints the literal as `Debug` prints a string, such as `"build-invalid"`.
impl fmt::Debug for Fixed {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Debug::fmt(self.0, formatter)
    }
}

/// Build a [`Fixed`] from a string literal, such as
/// `fixed!("Run mokly build.")`. Fixed text is the only text that prints
/// unchanged without a proof, so the macro takes a string literal only: a
/// constant, a function call, `concat!`, or `env!` does not compile, and
/// neither does runtime text:
///
/// ```compile_fail
/// let text: &'static str = String::from("runtime text").leak();
/// let _ = mokly_cli::fixed!(text);
/// ```
///
/// The expansion is a constant expression, so a `const` can hold the value.
#[macro_export]
macro_rules! fixed {
    ($text:literal) => {
        $crate::redaction::Fixed::only_for_fixed_macro($text)
    };
}
