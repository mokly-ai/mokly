//! Terminal text whose input parts the redactor made safe.

use std::fmt;
use std::ops::Deref;

use super::message::Computed;

/// Terminal text whose input parts the redactor made safe. Only the
/// redactor, fixed text, and computed values make one, so a terminal writer
/// that takes it cannot print input that skipped the redactor.
#[derive(Clone, Default, PartialEq, Eq)]
pub struct SafeText(String);

impl SafeText {
    /// Wrap the output of the redactor. Only the redactor calls it.
    pub(super) fn redacted(text: String) -> Self {
        Self(text)
    }

    /// Return the text.
    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// Add another safe text at the end.
    pub fn push(&mut self, other: &SafeText) {
        self.0.push_str(&other.0);
    }

    /// Add copy from Mokly's source code at the end.
    pub fn push_fixed(&mut self, text: &'static str) {
        self.0.push_str(text);
    }

    /// Add a value that Mokly computes at the end.
    pub fn push_computed(&mut self, value: impl Computed) {
        self.0.push_str(&value.to_string());
    }
}

/// A safe text of copy from Mokly's source code.
impl From<&'static str> for SafeText {
    fn from(text: &'static str) -> Self {
        Self(text.to_owned())
    }
}

impl Deref for SafeText {
    type Target = str;

    fn deref(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for SafeText {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Display::fmt(&self.0, formatter)
    }
}

impl fmt::Debug for SafeText {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Debug::fmt(&self.0, formatter)
    }
}

impl PartialEq<str> for SafeText {
    fn eq(&self, other: &str) -> bool {
        self.as_str() == other
    }
}

impl PartialEq<&str> for SafeText {
    fn eq(&self, other: &&str) -> bool {
        self.as_str() == *other
    }
}

impl PartialEq<String> for SafeText {
    fn eq(&self, other: &String) -> bool {
        self.as_str() == other.as_str()
    }
}

/// Joins the texts in order, with no separator.
impl FromIterator<SafeText> for SafeText {
    fn from_iter<I: IntoIterator<Item = SafeText>>(texts: I) -> Self {
        Self(texts.into_iter().map(|text| text.0).collect())
    }
}
