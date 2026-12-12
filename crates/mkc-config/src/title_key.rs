//! The optional Anthropic API key of the session title calls.

use std::fmt;

use crate::settings::Environment;

pub(crate) const TITLE_KEY: &str = "MKC_TITLE_KEY";

/// The most characters of a title key.
const LONGEST_KEY: usize = 4_096;

/// The `MKC_TITLE_KEY` setting. No value of it stops the API.
#[derive(Debug)]
pub enum TitleKey {
    /// Absent or empty: titles use the first line of the first message.
    Off,
    /// Set, but not 1 to 4,096 visible ASCII characters: ignored.
    Invalid,
    /// The Anthropic API key of the title calls.
    Set(TitleSecret),
}

/// A title key, with a redacted `Debug` and no serialization.
pub struct TitleSecret(String);

impl TitleSecret {
    /// The key, only for the `x-api-key` header of a title call.
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for TitleSecret {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("TitleSecret([redacted])")
    }
}

/// Read the optional title key. An invalid value is returned as [`TitleKey::Invalid`].
pub fn read_title_key(environment: &dyn Environment) -> TitleKey {
    match environment.get(TITLE_KEY) {
        None => TitleKey::Off,
        Some(value) if value.is_empty() => TitleKey::Off,
        Some(value)
            if value.len() <= LONGEST_KEY && value.bytes().all(|byte| byte.is_ascii_graphic()) =>
        {
            TitleKey::Set(TitleSecret(value))
        }
        Some(_) => TitleKey::Invalid,
    }
}

#[cfg(test)]
#[path = "_tests_/title_key_tests.rs"]
mod tests;
