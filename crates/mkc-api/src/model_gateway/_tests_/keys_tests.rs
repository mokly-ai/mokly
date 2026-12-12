//! The derivation of the turn-token keys from the keys of `MKC_SECRET_KEYS`.

#![allow(clippy::unwrap_used)]

use crate::model_gateway::keys::derive_keys;

fn signing_key(id: &str, material: [u8; 32]) -> [u8; 32] {
    derive_keys(&[(id.into(), material)])
        .unwrap()
        .signing
        .key
        .to_bytes()
}

#[test]
fn a_key_derives_one_signing_key_and_another_id_or_key_derives_another() {
    let derived = signing_key("one", [1; 32]);

    assert_eq!(signing_key("one", [1; 32]), derived, "the same key");
    assert_ne!(signing_key("two", [1; 32]), derived, "another key ID");
    assert_ne!(signing_key("one", [2; 32]), derived, "another key");
}
