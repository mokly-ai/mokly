//! Small typed versions of the release measurement shapes.

use std::sync::Arc;

use mokly_element_match::ElementMatch;
use mokly_model::element_map::{
    ElementMapV1, ElementPlace, ElementRegion, ElementRegionKind, ElementRow, ElementSource,
    FNV1A_OFFSET_BASIS, extend_tag_checksum, tag_digest,
};
use mokly_model::output::validation::FILE_LIMIT;
use mokly_model::versions::ELEMENT_MAP;

pub(super) const EMPTY: &[u8] = br#"{"schemaVersion":1,"count":0,"tagChecksum":2166136261,"strings":[],"regions":[],"rows":[]}"#;
pub(super) const ONE_ROW: &[u8] = br#"{"schemaVersion":1,"count":1,"tagChecksum":3868978380,"strings":["p"],"regions":[],"rows":[[0,0,null,null,null,null,null,4116459851]]}"#;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Shape {
    Tag,
    Id,
    Text,
    SourceClass,
    Instances,
    TextChange,
    OneByteStrings,
    HexRegionKeys,
}

pub(super) struct Fixture {
    pub(super) name: &'static str,
    pub(super) earlier: Arc<[u8]>,
    pub(super) later: Arc<[u8]>,
    pub(super) len: usize,
    pub(super) probe: usize,
    pub(super) expected: Option<ElementMatch>,
}

pub(super) fn cases() -> impl Iterator<Item = Fixture> {
    use ElementMatch::{Changed, Matched, Moved, Present, PresentChanged};
    use Shape::{HexRegionKeys, Id, Instances, OneByteStrings, SourceClass, Tag, Text, TextChange};

    [
        ("tag insert", Tag, 239, Some(Changed)),
        ("id insert", Id, 239, Some(Present { element: 121 })),
        ("text insert", Text, 239, Some(Present { element: 121 })),
        ("source and class insert", SourceClass, 239, Some(Changed)),
        ("instance insert", Instances, 239, Some(Changed)),
        (
            "text change",
            TextChange,
            240,
            Some(PresentChanged { element: 120 }),
        ),
        ("one-byte strings", OneByteStrings, 0, None),
        ("many region keys", HexRegionKeys, 0, None),
    ]
    .into_iter()
    .map(|(name, shape, len, expected)| Fixture {
        name,
        earlier: input(shape, false),
        later: input(shape, true),
        len,
        probe: 120,
        expected,
    })
    .chain([
        Fixture {
            name: "crossing text runs",
            earlier: entry(&[(2, None), (1, None)]),
            later: entry(&[(1, None), (2, None)]),
            len: 2,
            probe: 0,
            expected: Some(Moved { element: 1 }),
        },
        Fixture {
            name: "scored class",
            earlier: entry(&[(1, Some(1))]),
            later: entry(&[(2, None), (3, Some(1))]),
            len: 1,
            probe: 0,
            expected: Some(Matched {
                element: 1,
                score: 45,
            }),
        },
    ])
}

fn input(shape: Shape, later: bool) -> Arc<[u8]> {
    let mut strings = vec!["p".to_owned()];
    let mut regions = Vec::new();
    if shape == Shape::SourceClass {
        strings.extend(["card".to_owned(), "specs/page.html".to_owned()]);
    }
    let count = match shape {
        Shape::OneByteStrings => {
            strings = vec!["x".to_owned(); 256];
            0
        }
        Shape::HexRegionKeys => {
            regions.extend(
                (0..256)
                    .map(|key| region(ElementRegionKind::Slot, key, Some(ElementPlace(None, 0)))),
            );
            0
        }
        Shape::TextChange => 240,
        _ => 239 + usize::from(later),
    };
    if shape == Shape::Instances {
        regions.extend((0..24).map(|key| region(ElementRegionKind::Instance, key, None)));
    }
    let rows = (0..count)
        .map(|index| {
            let logical = index + usize::from(!later && shape != Shape::TextChange && index >= 120);
            let id = (shape == Shape::Id).then(|| {
                let id = strings.len();
                strings.push(format!("id{logical}"));
                id
            });
            let digest = match shape {
                Shape::TextChange if later && index == 120 => 241,
                Shape::Text | Shape::TextChange => (logical + 1) as u32,
                _ => FNV1A_OFFSET_BASIS,
            };
            let source = (shape == Shape::SourceClass).then_some(ElementSource(2, logical + 1, 1));
            ElementRow(
                0,
                0,
                None,
                (shape == Shape::Instances).then_some(logical / 10),
                id,
                source.as_ref().map(|_| 1),
                source,
                digest,
            )
        })
        .collect();
    encode(strings, regions, rows)
}

fn region(kind: ElementRegionKind, key: usize, place: Option<ElementPlace>) -> ElementRegion {
    ElementRegion(kind, Some(format!("{key:064x}")), place)
}

fn entry(rows: &[(u32, Option<usize>)]) -> Arc<[u8]> {
    encode(
        vec!["p".to_owned(), "card".to_owned()],
        vec![],
        rows.iter()
            .map(|&(text, class)| ElementRow(0, 0, None, None, None, class, None, text))
            .collect(),
    )
}

fn encode(strings: Vec<String>, regions: Vec<ElementRegion>, rows: Vec<ElementRow>) -> Arc<[u8]> {
    let digest = tag_digest("p");
    let tag_checksum = rows.iter().fold(FNV1A_OFFSET_BASIS, |hash, _| {
        extend_tag_checksum(hash, digest)
    });
    ElementMapV1 {
        schema_version: ELEMENT_MAP,
        count: rows.len(),
        tag_checksum,
        strings,
        regions,
        rows,
    }
    .encode_canonical(FILE_LIMIT)
    .unwrap()
}

pub(super) fn scratch_input() -> Vec<u8> {
    let zeros = "0".repeat(20_000);
    let escaped = "\\u0078".repeat(16_384);
    let open = "[".repeat(16_384);
    let close = "]".repeat(16_384);
    format!(
        r#"{{"schemaVersion":1.0{zeros}e+{zeros},"count":0,"tagChecksum":2166136261,"strings":["{escaped}"],"regions":[],"rows":[],"ignored":{open}null{close}}}"#,
    )
    .into_bytes()
}
