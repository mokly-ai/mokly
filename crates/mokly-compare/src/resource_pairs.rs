//! Pair the files of a moved view with the files that take their place in the other view.
//!
//! Two frames or stylesheets with equal bytes write the same addresses. So the references of
//! both views tell which files must be equal, and an unrelated equal file proves nothing.

use std::collections::{BTreeMap, BTreeSet};

use mokly_graph::closure::Closure;
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::resource_memo::ResourceMemo;

/// The file kinds whose only removed and only added file pair with no other proof.
const KINDS: [&str; 14] = [
    "css", "png", "svg", "jpg", "jpeg", "webp", "avif", "gif", "woff", "woff2", "ttf", "otf",
    "html", "pdf",
];

const SIDES: [ReviewSide; 2] = [ReviewSide::Before, ReviewSide::After];

/// The counterparts of the files that only one view of a move reaches.
#[derive(Default)]
pub(crate) struct ResourcePairs {
    /// Each base file with the one current file that replaces it. Addresses map through
    /// these pairs, so the map holds only references of the paired view.
    pub(crate) aliases: BTreeMap<String, String>,
    /// More pairs of a current and a base file that must be equal. A file can be in more
    /// than one of them, so no address maps through them.
    pub(crate) others: BTreeSet<(String, String)>,
    /// Whether every readable file that only one view reaches has a counterpart.
    pub(crate) complete: bool,
}

/// Pair in this order:
///
/// 1. By an equal digest that is unique on both sides.
/// 2. As the only file of one kind that is left.
/// 3. With any file of the other view that has equal bytes.
///
/// Each new alias also pairs the files that both of its files name by the same address.
pub(crate) fn pair(
    before: &Closure,
    after: &Closure,
    memo: &dyn ResourceMemo,
) -> Result<ResourcePairs> {
    let paths = [before, after].map(|closure| {
        closure
            .evidence
            .iter()
            .map(|resource| resource.path.as_str())
            .collect::<BTreeSet<_>>()
    });
    let mut pairer = Pairer {
        memo,
        views: [
            View::new(before, &paths[0], &paths[1]),
            View::new(after, &paths[1], &paths[0]),
        ],
        result: ResourcePairs::default(),
    };
    pairer.unique_bytes()?;
    for kind in KINDS {
        pairer.only_of_kind(kind)?;
    }
    pairer.result.complete = pairer.any_equal_bytes(&paths)?;
    Ok(pairer.result)
}

/// One side of a move.
struct View<'a> {
    /// Files that only this view reaches and that are in no pair yet.
    open: BTreeSet<&'a str>,
    /// Targets by the address that each referring file writes.
    references: BTreeMap<&'a str, BTreeMap<&'a str, &'a str>>,
}

impl<'a> View<'a> {
    fn new(closure: &'a Closure, own: &BTreeSet<&'a str>, other: &BTreeSet<&'a str>) -> Self {
        let open: BTreeSet<_> = own.difference(other).copied().collect();
        let mut references = BTreeMap::<_, BTreeMap<_, _>>::new();
        if !open.is_empty() {
            for reference in &closure.references {
                references
                    .entry(reference.source.as_str())
                    .or_default()
                    .insert(reference.url.as_str(), reference.path.as_str());
            }
        }
        Self { open, references }
    }
}

struct Pairer<'a> {
    memo: &'a dyn ResourceMemo,
    views: [View<'a>; 2],
    result: ResourcePairs,
}

impl<'a> Pairer<'a> {
    fn unique_bytes(&mut self) -> Result<()> {
        let mut digests = [BTreeMap::new(), BTreeMap::new()];
        for ((view, side), digests) in self.views.iter().zip(SIDES).zip(&mut digests) {
            for path in &view.open {
                if let Some(digest) = self.memo.fact(side, path)?.digest {
                    digests.entry(digest).or_insert_with(Vec::new).push(*path);
                }
            }
        }
        let [before, after] = digests;
        let pairs = before
            .iter()
            .filter_map(|(digest, before)| {
                match (before.as_slice(), after.get(digest)?.as_slice()) {
                    ([before], [after]) => Some((*before, *after)),
                    _ => None,
                }
            })
            .collect();
        self.accept(pairs)
    }

    fn only_of_kind(&mut self, kind: &str) -> Result<()> {
        let suffix = format!(".{kind}");
        let [before, after] = self.views.each_ref().map(|view| {
            let mut paths = view.open.iter().filter(|path| path.ends_with(&suffix));
            paths.next().filter(|_| paths.next().is_none()).copied()
        });
        self.accept(before.zip(after).into_iter().collect())
    }

    /// Alias each pair, then pair the files that both of its files name by the same address.
    fn accept(&mut self, mut pairs: Vec<(&'a str, &'a str)>) -> Result<()> {
        for (before, after) in &pairs {
            self.alias(before, after);
        }
        while let Some((before, after)) = pairs.pop() {
            let [left, right] = &self.views;
            let (Some(left), Some(right)) =
                (left.references.get(before), right.references.get(after))
            else {
                continue;
            };
            let named: Vec<_> = left
                .iter()
                .filter_map(|(url, before)| Some((*before, *right.get(url)?)))
                .filter(|(before, after)| before != after)
                .collect();
            let equal = self.equal_bytes(before, after)?;
            for (before, after) in named {
                if self.result.aliases.get(before).map(String::as_str) == Some(after) {
                    continue;
                }
                if self.views[0].open.contains(before) && self.views[1].open.contains(after) {
                    self.alias(before, after);
                } else if equal && self.result.others.insert((after.into(), before.into())) {
                    self.close(before, after);
                } else {
                    continue;
                }
                pairs.push((before, after));
            }
        }
        Ok(())
    }

    fn alias(&mut self, before: &str, after: &str) {
        self.close(before, after);
        self.result.aliases.insert(before.into(), after.into());
    }

    fn close(&mut self, before: &str, after: &str) {
        self.views[0].open.remove(before);
        self.views[1].open.remove(after);
    }

    fn equal_bytes(&self, before: &str, after: &str) -> Result<bool> {
        let digest = self.memo.fact(ReviewSide::Before, before)?.digest;
        Ok(digest.is_some() && digest == self.memo.fact(ReviewSide::After, after)?.digest)
    }

    /// Pair the files left, and test that only unreadable files stay without a counterpart.
    fn any_equal_bytes(&mut self, paths: &[BTreeSet<&str>; 2]) -> Result<bool> {
        let mut complete = true;
        for (index, side) in SIDES.into_iter().enumerate() {
            if self.views[index].open.is_empty() {
                continue;
            }
            let mut counterparts = BTreeMap::new();
            for path in &paths[1 - index] {
                if let Some(digest) = self.memo.fact(SIDES[1 - index], path)?.digest {
                    counterparts.entry(digest).or_insert(*path);
                }
            }
            for path in &self.views[index].open {
                let fact = self.memo.fact(side, path)?;
                let counterpart = fact.digest.and_then(|digest| counterparts.get(&digest));
                match (side, counterpart) {
                    (ReviewSide::Before, Some(after)) => {
                        self.result.others.insert(((*after).into(), (*path).into()));
                    }
                    (ReviewSide::After, Some(before)) => {
                        self.result
                            .others
                            .insert(((*path).into(), (*before).into()));
                    }
                    (_, None) => complete &= fact.unavailable,
                }
            }
        }
        Ok(complete)
    }
}
