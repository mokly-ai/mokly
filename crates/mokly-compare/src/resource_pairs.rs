//! The files of a moved view next to the files that take their place in the other view.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};

use mokly_graph::closure::Closure;
use mokly_graph::resource_reach::{ReachedResource, ResourceReach};
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::resource_memo::ResourceMemo;

/// A current and a base path, in the order of the evidence.
pub(crate) type Pair = (String, String);

/// The counterparts of the files of a moved view. An entry that did not move has none.
#[derive(Default)]
pub(crate) struct ResourcePairs {
    /// Each base file with the one current file that replaces it. Addresses map through
    /// these pairs, so the map holds only references of the paired view.
    pub(crate) aliases: BTreeMap<String, String>,
    /// Each pair that two files with equal bytes name by one address, with those two files.
    /// A file can be in more than one of these pairs.
    pub(super) named: BTreeMap<Pair, BTreeSet<Pair>>,
    /// The files with no alias, each with any file of the other view that has equal bytes.
    pub(super) copies: BTreeSet<Pair>,
}

impl ResourcePairs {
    /// The current and the base path of each comparison, in the order of the current path. A
    /// file in no pair compares with its own path.
    pub(crate) fn compared<'a>(
        &'a self,
        [before, after]: [&'a Closure; 2],
    ) -> BTreeSet<(&'a str, &'a str)> {
        let [before, after] = [before, after].map(evidence_paths);
        let mut pairs: BTreeSet<_> = self
            .aliases
            .iter()
            .map(|(before, after)| (after.as_str(), before.as_str()))
            .chain(
                self.named
                    .keys()
                    .chain(&self.copies)
                    .map(|(after, before)| (after.as_str(), before.as_str())),
            )
            .collect();
        let (paired_after, paired_before): (BTreeSet<_>, BTreeSet<_>) =
            pairs.iter().copied().unzip();
        pairs.extend(
            before
                .union(&after)
                .filter(
                    |path| match (before.contains(*path), after.contains(*path)) {
                        (true, false) => !paired_before.contains(*path),
                        (false, true) => !paired_after.contains(*path),
                        _ => true,
                    },
                )
                .map(|path| (*path, *path)),
        );
        pairs
    }

    /// Compare one of the `compared` pairs. Equal bytes write the same addresses, and the
    /// files that they name are pairs of their own.
    pub(crate) fn equal(&self, memo: &dyn ResourceMemo, before: &str, after: &str) -> Result<bool> {
        Ok(before != after && equal_bytes(memo, before, after)?
            || memo.equal(before, after, &self.aliases)?)
    }

    /// Whether the files that name a pair by one address decide which documents compare it.
    pub(crate) fn is_named(&self, before: &str, after: &str) -> bool {
        self.named.contains_key(&(after.into(), before.into()))
    }

    /// Whether the difference of a pair reaches `resource`, which one side holds. A reference
    /// of a file that names a pair belongs to that pair only.
    pub(crate) fn supplies(
        &self,
        (after, before): (&str, &str),
        side: ReviewSide,
        closure: &Closure,
        resource: &ReachedResource,
    ) -> bool {
        if own(after, before, side) != resource.path {
            return false;
        }
        let mut references = closure.references.iter().filter(|reference| {
            reference.path == resource.path
                && reference.owner == resource.owner
                && reference.ignores == resource.ignores
        });
        let named_by = |sources: &BTreeSet<Pair>, reference: &ResourceReach| {
            sources
                .iter()
                .any(|(after, before)| own(after, before, side) == reference.source)
        };
        if let Some(sources) = self.named.get(&(after.to_owned(), before.to_owned()))
            && references
                .clone()
                .any(|reference| named_by(sources, reference))
        {
            return true;
        }
        if before != after && self.aliases.get(before).is_none_or(|path| path != after) {
            return false;
        }
        let named: Vec<_> = self
            .named
            .iter()
            .filter(|((after, before), _)| own(after, before, side) == resource.path)
            .map(|(_, sources)| sources)
            .collect();
        named.is_empty()
            || references.any(|reference| !named.iter().any(|sources| named_by(sources, reference)))
    }

    /// The address map for the rules of one stylesheet pair. An address that both stylesheets
    /// write maps to the current file of this pair when both of its files are equal.
    pub(crate) fn style_aliases(
        &self,
        memo: &dyn ResourceMemo,
        closures: [&Closure; 2],
        before: &str,
        after: &str,
    ) -> Result<Cow<'_, BTreeMap<String, String>>> {
        let mut aliases = Cow::Borrowed(&self.aliases);
        if !self.is_named(before, after) {
            return Ok(aliases);
        }
        let [left, right] = [(closures[0], before), (closures[1], after)]
            .map(|(closure, source)| addresses(closure, source));
        for (url, before) in left {
            let Some(after) = right.get(url).copied() else {
                continue;
            };
            if equal_bytes(memo, before, after)? {
                aliases.to_mut().insert(before.into(), after.into());
            }
        }
        Ok(aliases)
    }
}

/// The file of one side of a pair.
fn own<'a>(after: &'a str, before: &'a str, side: ReviewSide) -> &'a str {
    match side {
        ReviewSide::Before => before,
        ReviewSide::After => after,
    }
}

pub(super) fn evidence_paths(closure: &Closure) -> BTreeSet<&str> {
    closure
        .evidence
        .iter()
        .map(|resource| resource.path.as_str())
        .collect()
}

fn addresses<'a>(closure: &'a Closure, source: &str) -> BTreeMap<&'a str, &'a str> {
    closure
        .references
        .iter()
        .filter(|reference| reference.source == source)
        .map(|reference| (reference.url.as_str(), reference.path.as_str()))
        .collect()
}

pub(super) fn equal_bytes(memo: &dyn ResourceMemo, before: &str, after: &str) -> Result<bool> {
    let digest = memo.fact(ReviewSide::Before, before)?.digest;
    Ok(digest.is_some() && digest == memo.fact(ReviewSide::After, after)?.digest)
}
