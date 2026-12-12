//! Sealed credentials authenticate their context and survive key rotation.

#![allow(clippy::unwrap_used)]

use super::{Error, KeyRing, SealingNonce};

const CREDENTIAL: &[u8] = b"{\"apiKey\":\"private-test-key\"}";
const CONTEXT: &[u8] = b"test-purpose/record-1";

#[test]
fn opens_only_with_the_saved_key_and_authenticated_context() {
    let keys = KeyRing::new([("old".into(), [1; 32])]).unwrap().unwrap();
    let sealed = keys
        .seal(SealingNonce([2; 12]), CONTEXT, CREDENTIAL)
        .unwrap();
    let plaintext = keys.open(&sealed.key_id, CONTEXT, &sealed.bytes).unwrap();
    assert_eq!(plaintext.expose(), CREDENTIAL);
    assert_eq!(format!("{plaintext:?}"), "OpenedSecret(<redacted>)");
    let wrong_context = keys
        .open(&sealed.key_id, b"test-purpose/record-2", &sealed.bytes)
        .unwrap_err();
    let wrong_key = keys
        .open("private-test-key", CONTEXT, &sealed.bytes)
        .unwrap_err();
    assert!(matches!(wrong_context, Error::Open));
    assert!(matches!(wrong_key, Error::UnknownKey));
    assert!(
        !format!("{wrong_context:?} {wrong_context} {wrong_key:?} {wrong_key}")
            .contains("private-test-key")
    );
}

#[test]
fn a_new_key_seals_and_the_previous_key_still_opens() {
    let old = KeyRing::new([("old".into(), [1; 32])]).unwrap().unwrap();
    let saved = old
        .seal(SealingNonce([2; 12]), CONTEXT, CREDENTIAL)
        .unwrap();
    let rotated = KeyRing::new([("new".into(), [3; 32]), ("old".into(), [1; 32])])
        .unwrap()
        .unwrap();
    assert_eq!(
        rotated
            .open(&saved.key_id, CONTEXT, &saved.bytes)
            .unwrap()
            .expose(),
        CREDENTIAL
    );
    let sealed = rotated
        .seal(SealingNonce([4; 12]), CONTEXT, CREDENTIAL)
        .unwrap();
    assert_eq!(sealed.key_id, "new");
    assert_eq!(&sealed.bytes[..12], &[4; 12]);
    assert_eq!(
        rotated
            .open(&sealed.key_id, CONTEXT, &sealed.bytes)
            .unwrap()
            .expose(),
        CREDENTIAL
    );
}
