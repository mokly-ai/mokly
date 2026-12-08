//! Mokly's own Anthropic API key, which pays for each turn on Mokly credits.

use crate::settings::{Environment, Error, Result};

/// The setting that holds Mokly's Anthropic API key.
pub(crate) const ANTHROPIC_API_KEY: &str = "MKC_ANTHROPIC_API_KEY";
/// The most characters that a key can hold.
const MAX_KEY_LENGTH: usize = 4096;

/// Mokly's Anthropic API key, with no debug, display, clone or serialization
/// implementation.
pub struct MoklyKey(String);

impl MoklyKey {
    /// Give the key up once, when the model gateway takes it.
    pub fn into_secret(self) -> String {
        self.0
    }
}

/// Read the optional key. An absent or empty value configures no key.
///
/// A key holds 1 to 4096 visible ASCII characters. Any other value fails with
/// the name of the setting only.
pub(crate) fn read_mokly_claude_key(environment: &dyn Environment) -> Result<Option<MoklyKey>> {
    let Some(value) = environment
        .get(ANTHROPIC_API_KEY)
        .filter(|value| !value.is_empty())
    else {
        return Ok(None);
    };
    if value.len() > MAX_KEY_LENGTH || !value.bytes().all(|byte| byte.is_ascii_graphic()) {
        return Err(Error::Invalid(ANTHROPIC_API_KEY));
    }
    Ok(Some(MoklyKey(value)))
}

#[cfg(test)]
#[path = "_tests_/mokly_keys_tests.rs"]
mod tests;
