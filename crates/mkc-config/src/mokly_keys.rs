//! Mokly's own Anthropic API key, which pays for each turn on Mokly credits.

use std::fmt;

use crate::settings::Environment;

/// The setting that holds Mokly's Anthropic API key.
pub(crate) const ANTHROPIC_API_KEY: &str = "MKC_ANTHROPIC_API_KEY";
/// The most characters that a key can hold.
const MAX_KEY_LENGTH: usize = 4096;

/// The `MKC_ANTHROPIC_API_KEY` setting. No value of it stops the API.
#[derive(Debug)]
pub enum MoklyKey {
    /// Absent or empty: the API serves no Mokly credits.
    Off,
    /// Set, but not 1 to 4096 visible ASCII characters: the API serves no
    /// Mokly credits.
    Invalid,
    /// Mokly's Anthropic API key.
    Set(MoklySecret),
}

/// Mokly's Anthropic API key, with a redacted `Debug` and no serialization.
pub struct MoklySecret(String);

impl MoklySecret {
    /// Give the key up once, when the model gateway takes it.
    pub fn into_secret(self) -> String {
        self.0
    }
}

impl fmt::Debug for MoklySecret {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("MoklySecret([redacted])")
    }
}

/// Read the optional key. An invalid value is returned as [`MoklyKey::Invalid`].
pub fn read_mokly_key(environment: &dyn Environment) -> MoklyKey {
    match environment.get(ANTHROPIC_API_KEY) {
        None => MoklyKey::Off,
        Some(value) if value.is_empty() => MoklyKey::Off,
        Some(value)
            if value.len() <= MAX_KEY_LENGTH
                && value.bytes().all(|byte| byte.is_ascii_graphic()) =>
        {
            MoklyKey::Set(MoklySecret(value))
        }
        Some(_) => MoklyKey::Invalid,
    }
}

#[cfg(test)]
#[path = "_tests_/mokly_keys_tests.rs"]
mod tests;
