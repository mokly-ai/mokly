//! Ordered keys for sealing and opening stored secrets.

use base64::Engine;
use base64::engine::general_purpose::{URL_SAFE, URL_SAFE_NO_PAD};

use crate::settings::{Environment, Error, Result};

pub(crate) const SECRET_KEYS: &str = "MKC_SECRET_KEYS";

/// A configured 256-bit key, with no debug or serialization implementation.
pub struct SecretKey {
    id: String,
    material: [u8; 32],
}

impl SecretKey {
    /// Consume a configured key when initializing the cipher.
    pub fn into_parts(self) -> (String, [u8; 32]) {
        (self.id, self.material)
    }
}

/// Read the optional ordered key list from an environment.
pub fn read_secret_keys(environment: &dyn Environment) -> Result<Vec<SecretKey>> {
    let Some(value) = environment
        .get(SECRET_KEYS)
        .filter(|value| !value.is_empty())
    else {
        return Ok(Vec::new());
    };
    let mut keys: Vec<SecretKey> = Vec::new();
    for entry in value.split(',') {
        let key = parse_key(entry).ok_or(Error::Invalid(SECRET_KEYS))?;
        if keys.iter().any(|other| other.id == key.id) {
            return Err(Error::Invalid(SECRET_KEYS));
        }
        keys.push(key);
    }
    Ok(keys)
}

fn parse_key(entry: &str) -> Option<SecretKey> {
    let (id, encoded) = entry.split_once(':')?;
    if id.is_empty() || id.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return None;
    }
    let material = URL_SAFE_NO_PAD
        .decode(encoded)
        .or_else(|_| URL_SAFE.decode(encoded))
        .ok()?
        .try_into()
        .ok()?;
    Some(SecretKey {
        id: id.to_owned(),
        material,
    })
}

#[cfg(test)]
#[path = "_tests_/secret_keys_tests.rs"]
mod tests;
