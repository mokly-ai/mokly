//! Index the readers of each name in a stylesheet or document's style attributes.

use std::collections::{BTreeMap, BTreeSet};
use std::mem;

use crate::token_references::{DeclarationReaders, opaque_names};

#[derive(Default)]
pub(crate) struct NameReaders {
    pub(crate) targets: Vec<usize>,
    pub(crate) aliases: BTreeSet<String>,
}

#[derive(Default)]
pub(crate) struct ReaderIndex {
    pub(crate) names: BTreeMap<String, NameReaders>,
    pub(crate) opaque: BTreeSet<String>,
    pub(crate) unreadable: bool,
}

impl ReaderIndex {
    pub(crate) fn add(&mut self, target: usize, readers: DeclarationReaders) {
        self.unreadable |= readers.unreadable;
        for name in readers.names {
            self.names.entry(name).or_default().targets.push(target);
        }
        for (name, aliases) in readers.aliases {
            self.names.entry(name).or_default().aliases.extend(aliases);
        }
    }

    pub(crate) fn opaque(&mut self, text: &str) {
        self.unreadable |= opaque_names(text, &mut self.opaque);
    }

    pub(crate) fn is_empty(&self) -> bool {
        !self.unreadable && self.names.is_empty() && self.opaque.is_empty()
    }

    pub(crate) fn bytes(&self) -> usize {
        self.names
            .iter()
            .map(|(name, readers)| {
                name.capacity()
                    + mem::size_of::<(String, NameReaders)>()
                    + 32
                    + readers.targets.capacity() * mem::size_of::<usize>()
                    + string_set_bytes(&readers.aliases)
            })
            .sum::<usize>()
            + string_set_bytes(&self.opaque)
    }
}

fn string_set_bytes(names: &BTreeSet<String>) -> usize {
    names.iter().map(|name| name.capacity() + 40).sum()
}
