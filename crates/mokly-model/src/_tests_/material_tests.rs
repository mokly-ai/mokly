//! Historical snapshot identities keep their permanent catalogue and base preimage.

use crate::material::{catalogue_key, digest, historical_snapshot_key};

#[test]
fn historical_id_uses_the_permanent_catalogue_base_and_entry_preimage() {
    let identity = catalogue_key("mokly.config.json");
    let first = historical_snapshot_key(&identity, &"a".repeat(40), "screen", "home");
    let second = historical_snapshot_key(&identity, &"b".repeat(40), "screen", "home");
    assert_eq!(first.len(), 64);
    assert_ne!(first, second);
    insta::assert_snapshot!(first);
}

#[test]
fn digest_matches_sha256_fips_vectors() {
    assert_eq!(
        digest(b"abc"),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    assert_eq!(
        digest(b""),
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
}
