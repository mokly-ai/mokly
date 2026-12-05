//! The map encoder must preserve the canonical wire bytes.

use crate::canonical;
use crate::element_map::{
    ElementMapV1, ElementPlace, ElementRegion, ElementRegionKind, ElementRow, ElementSource,
    FNV1A_OFFSET_BASIS,
};
use crate::versions::ELEMENT_MAP;

#[test]
fn bounded_map_encoding_preserves_canonical_bytes() {
    let empty = ElementMapV1 {
        schema_version: ELEMENT_MAP,
        count: 0,
        tag_checksum: FNV1A_OFFSET_BASIS,
        strings: vec![],
        regions: vec![],
        rows: vec![],
    };
    let populated = ElementMapV1 {
        schema_version: ELEMENT_MAP,
        count: 2,
        tag_checksum: 1_391_626_633,
        strings: [
            "p",
            "s\u{00e9}l\"ect\\\n\t\u{0000}",
            "class 🥝",
            "views/caf\u{00e9}.html",
        ]
        .map(str::to_owned)
        .into(),
        regions: vec![
            ElementRegion(ElementRegionKind::Root, None, None),
            ElementRegion(
                ElementRegionKind::Instance,
                Some("cl\u{00e9}\"\u{0001}".into()),
                None,
            ),
            ElementRegion(
                ElementRegionKind::Instance,
                Some("empty".into()),
                Some(ElementPlace(Some(0), 1)),
            ),
        ],
        rows: vec![
            ElementRow(
                0,
                0,
                None,
                Some(0),
                Some(1),
                Some(2),
                Some(ElementSource(3, 19, 4)),
                4_116_459_851,
            ),
            ElementRow(0, 0, Some(0), Some(1), None, None, None, FNV1A_OFFSET_BASIS),
        ],
    };
    for (label, map) in [("empty body", empty), ("populated body", populated)] {
        let expected = canonical::to_string(&map).unwrap();
        assert_eq!(
            map.encode_canonical(expected.len()).as_deref(),
            Some(expected.as_bytes()),
            "{label}"
        );
    }
}
