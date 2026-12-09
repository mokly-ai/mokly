//! The shared element map address is rooted in the viewer namespace.

use crate::routes::{element_map, element_map_key};

#[test]
fn element_map_address_round_trips_one_document_key() {
    let key = "a".repeat(64);
    let path = element_map(&key);
    assert_eq!(path, format!("mokly-viewer/elements/{key}.json"));
    assert_eq!(element_map_key(&path), Some(key.as_str()));
    for invalid in [
        "mokly-viewer/entries/entry.json",
        "mokly-viewer/elements/.json",
        "mokly-viewer/elements/nested/entry.json",
        "mokly-viewer/elements/key.html",
    ] {
        assert_eq!(element_map_key(invalid), None, "{invalid}");
    }
}
