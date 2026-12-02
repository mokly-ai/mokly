//! Resolve row values independently of the order of the string tables.

use mokly_model::element_map::{ElementMapV1, ElementRow, FNV1A_OFFSET_BASIS};

#[derive(Clone, Copy, Debug)]
pub(super) struct Row<'a> {
    pub(super) number: usize,
    pub(super) parent: Option<usize>,
    pub(super) signature: Signature<'a>,
}

#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd)]
pub(super) struct Signature<'a> {
    pub(super) tag: Option<&'a str>,
    pub(super) namespace: Option<u8>,
    pub(super) id: Option<&'a str>,
    pub(super) class: Option<&'a str>,
    pub(super) text: u32,
}

impl<'a> Row<'a> {
    pub(super) fn new(map: &'a ElementMapV1, number: usize, row: &ElementRow) -> Self {
        let string = |index| map.strings.get(index).map(String::as_str);
        Self {
            number,
            parent: row.2.filter(|&parent| parent < number),
            signature: Signature {
                tag: string(row.0),
                namespace: (row.1 <= 2).then_some(row.1),
                id: row.4.and_then(string),
                class: row.5.and_then(string),
                text: row.7,
            },
        }
    }
}

impl<'a> Signature<'a> {
    pub(super) fn tag_and_namespace(self) -> Option<(&'a str, u8)> {
        self.tag.zip(self.namespace)
    }

    pub(super) fn id(self) -> Option<&'a str> {
        self.id.filter(|id| !id.is_empty())
    }

    pub(super) fn text(self) -> Option<u32> {
        (self.text != FNV1A_OFFSET_BASIS).then_some(self.text)
    }

    pub(super) fn text_identity(self) -> Option<((&'a str, u8), u32)> {
        self.tag_and_namespace().zip(self.text())
    }

    pub(super) fn textless_tag(self) -> Option<(&'a str, u8)> {
        self.tag_and_namespace().filter(|_| self.text().is_none())
    }
}
