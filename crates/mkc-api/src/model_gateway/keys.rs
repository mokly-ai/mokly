//! Ed25519 turn-token keys derived from the keys of `MKC_SECRET_KEYS`.
//!
//! Each key gives one Ed25519 key with HKDF-SHA256: the salt is a fixed
//! turn-token label, the input is the key, and the info is the key ID, which
//! a turn token names as its `kid`. The first key signs, and the gateway
//! checks the first two, so a rotation that puts a new key first keeps the
//! running turns.

use std::collections::BTreeMap;

use ed25519_dalek::{SigningKey, VerifyingKey};
use ring::hkdf;

/// The HKDF salt that binds each derived key to turn tokens.
const TURN_TOKEN_LABEL: &[u8] = b"mokly/turn-token/v1";
/// The number of keys, from the first, whose tokens the gateway checks.
const CHECKED_KEYS: usize = 2;

/// A failure to derive the turn-token keys.
#[derive(Debug, thiserror::Error)]
pub(super) enum KeyError {
    /// The key list holds no key.
    #[error("[mkc-api/model_gateway/keys] no turn-token key")]
    Empty,
    /// HKDF refused the length of the derived key.
    #[error("[mkc-api/model_gateway/keys] cannot derive a turn-token key")]
    Derivation,
}

/// The key that signs turn tokens, with the ID that its tokens name.
///
/// It has no `Debug`, so no log can print the key.
pub(super) struct TurnSigningKey {
    /// The ID of the key in `MKC_SECRET_KEYS`.
    pub(super) id: String,
    /// The derived Ed25519 signing key.
    pub(super) key: SigningKey,
}

/// The turn-token keys of one key list.
pub(super) struct TurnKeys {
    /// The signing key of the first key.
    pub(super) signing: TurnSigningKey,
    /// The verifying keys of the first two keys, by key ID.
    pub(super) verifying: BTreeMap<String, VerifyingKey>,
}

/// Derive the signing key of the first key and the checked keys of a key list.
pub(super) fn derive_keys(parts: &[(String, [u8; 32])]) -> Result<TurnKeys, KeyError> {
    let salt = hkdf::Salt::new(hkdf::HKDF_SHA256, TURN_TOKEN_LABEL);
    let mut checked = parts.iter().take(CHECKED_KEYS);
    let Some((id, material)) = checked.next() else {
        return Err(KeyError::Empty);
    };
    let signing = TurnSigningKey {
        id: id.clone(),
        key: derive(&salt, id, material)?,
    };
    let mut verifying = BTreeMap::from([(id.clone(), signing.key.verifying_key())]);
    for (id, material) in checked {
        verifying.insert(id.clone(), derive(&salt, id, material)?.verifying_key());
    }
    Ok(TurnKeys { signing, verifying })
}

fn derive(salt: &hkdf::Salt, id: &str, material: &[u8; 32]) -> Result<SigningKey, KeyError> {
    let info = [id.as_bytes()];
    let pseudorandom = salt.extract(material);
    let Ok(output) = pseudorandom.expand(&info, hkdf::HKDF_SHA256) else {
        return Err(KeyError::Derivation);
    };
    let mut seed = [0_u8; 32];
    if output.fill(&mut seed).is_err() {
        return Err(KeyError::Derivation);
    }
    Ok(SigningKey::from_bytes(&seed))
}
