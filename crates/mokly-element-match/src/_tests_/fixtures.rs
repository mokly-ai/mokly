//! Assemble typed maps with hand-written element and region records.

use mokly_model::element_map::{
    ElementMapV1, ElementRegion, ElementRow, ElementSource, FNV1A_OFFSET_BASIS,
    extend_tag_checksum, fnv1a, tag_digest,
};
use mokly_model::output::validation::FILE_LIMIT;
use mokly_model::versions::ELEMENT_MAP;

use crate::{AlignError, CheckedElementMap, ElementMatch, LookupBudget, read};

pub(super) struct FixtureRow {
    tag: &'static str,
    namespace: u8,
    parent: Option<usize>,
    region: Option<usize>,
    id: Option<&'static str>,
    class: Option<&'static str>,
    source_line: Option<usize>,
    text: &'static str,
}

pub(super) fn row(tag: &'static str) -> FixtureRow {
    FixtureRow {
        tag,
        namespace: 0,
        parent: None,
        region: None,
        id: None,
        class: None,
        source_line: None,
        text: "",
    }
}

impl FixtureRow {
    pub(super) fn namespace(mut self, namespace: u8) -> Self {
        self.namespace = namespace;
        self
    }

    pub(super) fn parent(mut self, parent: usize) -> Self {
        self.parent = Some(parent);
        self
    }

    pub(super) fn region(mut self, region: usize) -> Self {
        self.region = Some(region);
        self
    }

    pub(super) fn id(mut self, id: &'static str) -> Self {
        self.id = Some(id);
        self
    }

    pub(super) fn class(mut self, class: &'static str) -> Self {
        self.class = Some(class);
        self
    }

    pub(super) fn source_line(mut self, line: usize) -> Self {
        self.source_line = Some(line);
        self
    }

    pub(super) fn text(mut self, text: &'static str) -> Self {
        self.text = text;
        self
    }
}

pub(super) fn map(rows: &[FixtureRow]) -> ElementMapV1 {
    map_with_regions(vec![], rows)
}

pub(super) fn map_with_regions(regions: Vec<ElementRegion>, rows: &[FixtureRow]) -> ElementMapV1 {
    let mut strings: Vec<String> = Vec::new();
    let mut intern = |value: &str| {
        if let Some(index) = strings.iter().position(|existing| existing == value) {
            return index;
        }
        let index = strings.len();
        strings.push(value.to_owned());
        index
    };
    let mut tag_checksum = FNV1A_OFFSET_BASIS;
    let records = rows
        .iter()
        .map(|row| {
            tag_checksum = extend_tag_checksum(tag_checksum, tag_digest(row.tag));
            ElementRow(
                intern(row.tag),
                row.namespace,
                row.parent,
                row.region,
                row.id.map(&mut intern),
                row.class.map(&mut intern),
                row.source_line
                    .map(|line| ElementSource(intern("views/example.screen.html"), line, 1)),
                fnv1a(FNV1A_OFFSET_BASIS, row.text.as_bytes()),
            )
        })
        .collect();
    ElementMapV1 {
        schema_version: ELEMENT_MAP,
        count: rows.len(),
        tag_checksum,
        strings,
        regions,
        rows: records,
    }
}

pub(super) fn checked(map: &ElementMapV1, budget: &mut LookupBudget) -> CheckedElementMap {
    let bytes = map.encode_canonical(FILE_LIMIT).unwrap();
    read(&bytes, budget).unwrap()
}

pub(super) fn align(
    earlier: &ElementMapV1,
    later: &ElementMapV1,
) -> Result<Vec<ElementMatch>, AlignError> {
    let mut budget = LookupBudget::new();
    let earlier = checked(earlier, &mut budget);
    let later = checked(later, &mut budget);
    crate::align(&earlier, &later, budget)
}
