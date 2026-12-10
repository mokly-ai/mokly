//! Project checked row records onto shared integer string identities.

use mokly_model::element_map::{ElementRow, FNV1A_OFFSET_BASIS};

use crate::strings::{EMPTY, StringId};

#[derive(Clone, Copy, Debug)]
pub(super) struct Row {
    pub(super) number: usize,
    pub(super) parent: Option<usize>,
    pub(super) signature: Signature,
}

#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd)]
pub(super) struct Signature {
    pub(super) tag: StringId,
    pub(super) namespace: u8,
    id: Option<StringId>,
    class: Option<StringId>,
    text: u32,
}

impl Row {
    pub(super) fn new(strings: &[StringId], number: usize, row: &ElementRow) -> Self {
        Self {
            number,
            parent: row.2,
            signature: Signature {
                tag: strings[row.0],
                namespace: row.1,
                id: row.4.map(|index| strings[index]),
                class: row.5.map(|index| strings[index]),
                text: row.7,
            },
        }
    }
}

impl Signature {
    pub(super) fn tag_and_namespace(self) -> (StringId, u8) {
        (self.tag, self.namespace)
    }

    pub(super) fn id(self) -> Option<StringId> {
        self.id.filter(|&id| id != EMPTY)
    }

    pub(super) fn class(self) -> Option<StringId> {
        self.class.filter(|&class| class != EMPTY)
    }

    pub(super) fn text(self) -> Option<u32> {
        (self.text != FNV1A_OFFSET_BASIS).then_some(self.text)
    }

    pub(super) fn text_identity(self) -> Option<((StringId, u8), u32)> {
        self.text().map(|text| (self.tag_and_namespace(), text))
    }

    pub(super) fn textless_tag(self) -> Option<(StringId, u8)> {
        self.text().is_none().then_some(self.tag_and_namespace())
    }
}
