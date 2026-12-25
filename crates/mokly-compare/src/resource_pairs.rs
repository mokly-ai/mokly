//! The files of a moved view next to the files that take their place in the other view.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};

use mokly_graph::closure::Closure;
use mokly_graph::resource_reach::ResourceReach;
use mokly_model::evidence::EvidenceOwner;
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::resource_memo::ResourceMemo;

/// One place where both views load a file behind the same references.
#[derive(Clone, Eq, Ord, PartialEq, PartialOrd)]
pub(crate) struct Occurrence {
    pub(crate) before: String,
    pub(crate) after: String,
    /// The component that supplies the reference in each view, or none for the entry.
    pub(crate) owners: [Option<String>; 2],
    /// The HTML document that loads the file in the current view.
    pub(crate) document: String,
}

/// The counterparts of the files of a moved view. An entry that did not move has none.
#[derive(Default)]
pub(crate) struct ResourcePairs {
    /// Each base file with the one current file that replaces it. Addresses map through
    /// these pairs, so the map holds only references of the paired view.
    pub(crate) aliases: BTreeMap<String, String>,
    /// Each place where both views load a file. One file can have more than one.
    pub(crate) occurrences: BTreeSet<Occurrence>,
}

impl ResourcePairs {
    /// The files that an occurrence holds, each with the component that supplies it.
    pub(crate) fn covered(&self) -> BTreeSet<(ReviewSide, &str, Option<&str>)> {
        self.occurrences
            .iter()
            .flat_map(|occurrence| {
                let [before, after] = &occurrence.owners;
                [
                    (
                        ReviewSide::Before,
                        occurrence.before.as_str(),
                        before.as_deref(),
                    ),
                    (
                        ReviewSide::After,
                        occurrence.after.as_str(),
                        after.as_deref(),
                    ),
                ]
            })
            .collect()
    }
}

/// Compare the files of one occurrence. Equal bytes write the same addresses, and the files
/// that they name have occurrences of their own.
pub(crate) fn equal(
    memo: &dyn ResourceMemo,
    before: &str,
    after: &str,
    aliases: &BTreeMap<String, String>,
) -> Result<bool> {
    Ok(equal_bytes(memo, before, after)? || memo.equal(before, after, aliases)?)
}

/// The address map of one occurrence of two files. An address that both files write maps to
/// the file that the current one loads, when the two targets are equal.
pub(crate) fn address_map<'a>(
    aliases: &'a BTreeMap<String, String>,
    memo: &dyn ResourceMemo,
    closures: [&Closure; 2],
    before: &str,
    after: &str,
) -> Result<Cow<'a, BTreeMap<String, String>>> {
    let [left, right] = [(closures[0], before), (closures[1], after)]
        .map(|(closure, source)| addresses(&closure.references, source));
    let mut map = Cow::Borrowed(aliases);
    for (url, before) in left {
        let Some(after) = right.get(url).copied() else {
            continue;
        };
        if aliases.get(before).map_or(before, String::as_str) != after
            && equal_bytes(memo, before, after)?
        {
            map.to_mut().insert(before.into(), after.into());
        }
    }
    Ok(map)
}

pub(crate) fn evidence_paths(closure: &Closure) -> BTreeSet<&str> {
    closure
        .evidence
        .iter()
        .map(|resource| resource.path.as_str())
        .collect()
}

/// The target of each address that one file writes.
pub(crate) fn addresses<'a>(
    references: &'a [ResourceReach],
    source: &str,
) -> BTreeMap<&'a str, &'a str> {
    references
        .iter()
        .filter(|reference| reference.source == source)
        .map(|reference| (reference.url.as_str(), reference.path.as_str()))
        .collect()
}

pub(crate) fn component(owner: &EvidenceOwner) -> Option<&str> {
    match owner {
        EvidenceOwner::Entry => None,
        EvidenceOwner::Component { path } => Some(path),
    }
}

pub(crate) fn equal_bytes(memo: &dyn ResourceMemo, before: &str, after: &str) -> Result<bool> {
    let digest = memo.fact(ReviewSide::Before, before)?.digest;
    Ok(digest.is_some() && digest == memo.fact(ReviewSide::After, after)?.digest)
}
