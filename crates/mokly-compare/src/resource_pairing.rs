//! Find the one current file that replaces each base file of a moved view.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_graph::closure::Closure;
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::resource_memo::ResourceMemo;
use crate::resource_walk::{equal_bytes, references};

/// The files of a moved view next to the files that take their place in the other view. An
/// entry that did not move has none.
#[derive(Default)]
pub(crate) struct ResourcePairs {
    /// Each base file with the one current file that replaces it.
    pub(crate) aliases: BTreeMap<String, String>,
    /// The aliases and the equal files behind one address of two paired files. The two views
    /// compare their references through this map.
    pub(crate) addresses: BTreeMap<String, String>,
    /// Whether both views load equal files at each place. A file with unknown bytes gives no
    /// difference, so this alone never proves a move.
    pub(crate) equal: bool,
    /// The images and documents that differ at one place, and that no alias pairs.
    pub(crate) changes: BTreeSet<Place>,
    /// The stylesheets of each place. A stylesheet with other bytes has the current file of each
    /// base file that it names at the place.
    pub(crate) styles: BTreeMap<StylePlace, Option<BTreeMap<String, String>>>,
    /// The files, by view and component, that each place compares with another file than their
    /// alias or their own path.
    pub(crate) placed: BTreeSet<Usage>,
}

/// A file of one view, and the current path of the component that supplies the reference.
pub(crate) type Usage = (ReviewSide, String, Option<String>);

/// Two documents that take the same place in both views.
#[derive(Clone, Eq, Ord, PartialEq, PartialOrd)]
pub(crate) struct DocumentPlace {
    pub(crate) routes: [String; 2],
    /// The current path of the component that loads the documents. The views have none.
    pub(crate) component: Option<String>,
}

/// Two stylesheets behind one address, and the two documents that load them there.
#[derive(Clone, Eq, Ord, PartialEq, PartialOrd)]
pub(crate) struct StylePlace {
    pub(crate) before: String,
    pub(crate) after: String,
    pub(crate) documents: Arc<DocumentPlace>,
}

/// One place that both views load a file from.
#[derive(Clone, Eq, Ord, PartialEq, PartialOrd)]
pub(crate) struct Place {
    pub(crate) before: String,
    pub(crate) after: String,
    /// The current path of the component that supplies the reference, or none for the entry.
    pub(crate) component: Option<String>,
    /// The instance of the component in each view.
    pub(crate) instances: [Option<String>; 2],
    /// The two documents that load a stylesheet, through its imports too. Another file has none.
    pub(crate) documents: Option<Arc<DocumentPlace>>,
}

/// The file kinds whose only removed and only added file pair with no other proof.
const KINDS: [&str; 14] = [
    "css", "png", "svg", "jpg", "jpeg", "webp", "avif", "gif", "woff", "woff2", "ttf", "otf",
    "html", "pdf",
];

/// Pair the files that only one view names. A pair has a unique equal digest, or it holds the
/// only file of its kind that is left on each side. The result holds only references of the
/// paired view, so the address rewrite of HTML and CSS stays in that view.
pub(crate) fn aliases(
    closures: [&Closure; 2],
    memo: &dyn ResourceMemo,
) -> Result<BTreeMap<String, String>> {
    let [before, after] = closures.map(named);
    let mut left: BTreeSet<_> = &before - &after;
    let mut right: BTreeSet<_> = &after - &before;
    let mut pairs = equal_files(&left, &right, memo)?;
    for (before, after) in &pairs {
        left.remove(before);
        right.remove(after);
    }
    for kind in KINDS {
        let suffix = format!(".{kind}");
        if let (Some(before), Some(after)) = (only(&left, &suffix), only(&right, &suffix)) {
            pairs.push((before, after));
        }
    }
    Ok(pairs
        .into_iter()
        .map(|(before, after)| (before.into(), after.into()))
        .collect())
}

/// Add the equal files that two paired files write by one address. A file that the other view
/// names too, in a hint of the view itself included, keeps its own address.
pub(crate) fn addresses(
    closures: [&Closure; 2],
    memo: &dyn ResourceMemo,
    aliases: &BTreeMap<String, String>,
) -> Result<BTreeMap<String, String>> {
    let [from, to] = closures.map(references);
    let mut result = aliases.clone();
    let mut followed = BTreeSet::new();
    let mut pairs: Vec<_> = aliases
        .iter()
        .map(|(before, after)| (before.as_str(), after.as_str()))
        .collect();
    while let Some((before, after)) = pairs.pop() {
        if !followed.insert((before, after)) {
            continue;
        }
        let (Some(from), Some(to)) = (from.get(before), to.get(after)) else {
            continue;
        };
        for (url, before) in from {
            let Some(after) = to.get(url) else {
                continue;
            };
            if !names(closures[1], before) && equal_bytes(memo, before, after)? {
                result
                    .entry((*before).into())
                    .or_insert_with(|| (*after).into());
            }
            pairs.push((before, after));
        }
    }
    Ok(result)
}

/// The files that no place compares with their alias or their own path.
pub(crate) fn placed(
    visited: &BTreeSet<Place>,
    aliases: &BTreeMap<String, String>,
) -> BTreeSet<Usage> {
    let mut usages = [BTreeSet::new(), BTreeSet::new()];
    for place in visited {
        let own = *aliases.get(&place.before).unwrap_or(&place.before) == place.after;
        for (side, path) in [
            (ReviewSide::Before, &place.before),
            (ReviewSide::After, &place.after),
        ] {
            usages[usize::from(own)].insert((side, path.clone(), place.component.clone()));
        }
    }
    let [other, own] = usages;
    &other - &own
}

fn only<'a>(paths: &BTreeSet<&'a str>, suffix: &str) -> Option<&'a str> {
    let mut paths = paths.iter().filter(|path| path.ends_with(suffix));
    paths.next().filter(|_| paths.next().is_none()).copied()
}

/// The files that a view loads, and those that a hint inside a loaded file names.
fn named(closure: &Closure) -> BTreeSet<&str> {
    closure
        .evidence
        .iter()
        .chain(&closure.hints)
        .map(|resource| resource.path.as_str())
        .collect()
}

/// Whether any reference of a view names a file.
fn names(closure: &Closure, path: &str) -> bool {
    path.strip_prefix("static/")
        .is_some_and(|path| closure.files.contains(path))
}

fn equal_files<'a>(
    left: &BTreeSet<&'a str>,
    right: &BTreeSet<&'a str>,
    memo: &dyn ResourceMemo,
) -> Result<Vec<(&'a str, &'a str)>> {
    let digests = |side, paths: &BTreeSet<&'a str>| -> Result<_> {
        let mut digests = BTreeMap::<_, Vec<_>>::new();
        for path in paths {
            if let Some(digest) = memo.fact(side, path)?.digest {
                digests.entry(digest).or_default().push(*path);
            }
        }
        Ok(digests)
    };
    let before = digests(ReviewSide::Before, left)?;
    let after = digests(ReviewSide::After, right)?;
    Ok(before
        .iter()
        .filter_map(
            |(digest, before)| match (before.as_slice(), after.get(digest)?.as_slice()) {
                ([before], [after]) => Some((*before, *after)),
                _ => None,
            },
        )
        .collect())
}
