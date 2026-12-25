//! Validate both resource closures, prove relocation aliases, and collect rule evidence.

use mokly_css::attribution::{PageObservation, observe};
use mokly_css::rules;
use mokly_graph::closure::Closure;
use mokly_graph::comparison_input::RetainedComparisonInput;
use mokly_graph::types::RenderGeneration;
use mokly_model::evidence::{EvidenceOwner, ResourceEvidence};
use mokly_model::review_affected::ReviewSide;
use std::collections::{BTreeMap, BTreeSet};

use crate::comparison_error::CompareResult;
use crate::comparison_read_limit::{self, SideReadLimit};
use crate::css_documents::matching::DocumentCss;
use crate::error::Result;
use crate::material::mapped;
use crate::resource_memo::ResourceMemo;
use crate::{material_urls, resource_pairs};

/// Per-pair closure evidence that counts, outside the ignore regions of both sides. An entry
/// that did not move has no pairs.
pub(crate) struct Resources {
    pub(crate) before: Closure,
    pub(crate) after: Closure,
    /// The pairs that addresses map through, as in `ResourcePairs`.
    pub(crate) aliases: BTreeMap<String, String>,
    /// The other pairs of `ResourcePairs`.
    others: BTreeSet<(String, String)>,
}

impl Resources {
    /// Join the closures of both sides. `ignored` holds the ignore regions that hide their
    /// content, so the files of a region that one side lacks keep their evidence.
    pub(crate) fn join(closures: [Closure; 2], ignored: &BTreeSet<String>) -> Self {
        let [before, after] = closures.map(|closure| closure.without_ignored(ignored));
        Self {
            before,
            after,
            aliases: BTreeMap::new(),
            others: BTreeSet::new(),
        }
    }

    /// Pair the files of a moved view. False when a file that only one view reaches has no
    /// counterpart, so nothing proves that both views load equal files.
    pub(crate) fn pair(&mut self, memo: &dyn ResourceMemo) -> Result<bool> {
        let pairs = resource_pairs::pair(&self.before, &self.after, memo)?;
        self.aliases = pairs.aliases;
        self.others = pairs.others;
        Ok(pairs.complete)
    }

    /// The current and the base path of each comparison, in the order of the current path. A
    /// file in no pair compares with its own path.
    pub(crate) fn pairs(&self) -> BTreeSet<(&str, &str)> {
        let mut pairs: BTreeSet<_> = self
            .aliases
            .iter()
            .map(|(before, after)| (after.as_str(), before.as_str()))
            .chain(
                self.others
                    .iter()
                    .map(|(after, before)| (after.as_str(), before.as_str())),
            )
            .collect();
        let (paired_after, paired_before): (BTreeSet<_>, BTreeSet<_>) =
            pairs.iter().copied().unzip();
        let [before, after] = [&self.before, &self.after].map(|closure| {
            closure
                .evidence
                .iter()
                .map(|resource| resource.path.as_str())
                .collect::<BTreeSet<_>>()
        });
        for path in before.union(&after) {
            let paired = match (before.contains(path), after.contains(path)) {
                (true, false) => paired_before.contains(path),
                (false, true) => paired_after.contains(path),
                _ => false,
            };
            if !paired {
                pairs.insert((path, path));
            }
        }
        pairs
    }

    /// Compare one of `pairs`. Equal bytes write the same addresses, and the files that they
    /// name are pairs of their own.
    pub(crate) fn equal(&self, memo: &dyn ResourceMemo, before: &str, after: &str) -> Result<bool> {
        if before != after {
            let digest = memo.fact(ReviewSide::Before, before)?.digest;
            if digest.is_some() && digest == memo.fact(ReviewSide::After, after)?.digest {
                return Ok(true);
            }
        }
        memo.equal(before, after, &self.aliases)
    }
}

/// Read the base and head closures in order without computing memo-dependent aliases.
#[tracing::instrument(name = "review.resource-graph", skip_all, err)]
pub(crate) fn closures(
    before: &dyn RenderGeneration,
    after: &dyn RenderGeneration,
    before_route: Option<&str>,
    after_route: Option<&str>,
    retained: Option<RetainedComparisonInput>,
    reads: Option<&SideReadLimit>,
) -> Result<[Closure; 2]> {
    let left = match retained {
        Some(RetainedComparisonInput::Ready(input)) => input.closure,
        Some(RetainedComparisonInput::Deferred(recipe)) => recipe.closure(),
        None => before_route.map_or_else(
            || Ok(Closure::default()),
            |route| {
                comparison_read_limit::read(reads, ReviewSide::Before, || before.closure(route))
                    .compare()
            },
        )?,
    };
    let right = after_route.map_or_else(
        || Ok(Closure::default()),
        |route| {
            comparison_read_limit::read(reads, ReviewSide::After, || after.closure(route)).compare()
        },
    )?;
    Ok([left, right])
}

pub(crate) struct ResourceInput<'a> {
    pub(crate) resources: &'a Resources,
    pub(crate) paths: &'a BTreeMap<String, String>,
}

#[tracing::instrument(name = "review.css-analysis", skip_all, err)]
pub(crate) fn evidence(
    input: ResourceInput<'_>,
    css: &mut DocumentCss<'_>,
    observation: &mut PageObservation,
) -> Result<Vec<ResourceEvidence>> {
    let resources = input.resources;
    let mut output = Vec::new();
    for (path, before_path) in resources.pairs() {
        if resources.equal(css.memo, before_path, path)? {
            continue;
        }
        if path.ends_with(".css") {
            let diff = css.memo.diff(before_path, path, &resources.aliases)?;
            if matches!(diff.as_ref(), rules::RuleDiff::Resolved { added, removed, changed } if added.is_empty() && removed.is_empty() && changed.is_empty())
            {
                continue;
            }
            for context in css.contexts(path) {
                let matches = css.matching(&context, &diff);
                let [left, right] = css.trees(&context);
                observation
                    .rules
                    .extend(observe(path, &matches, left, right));
            }
        } else {
            for (side, side_path, paths) in [
                (&resources.before.evidence, before_path, input.paths),
                (&resources.after.evidence, path, &BTreeMap::new()),
            ] {
                for reference in side.iter().filter(|reference| reference.path == side_path) {
                    let owner = match &reference.owner {
                        EvidenceOwner::Entry => EvidenceOwner::Entry,
                        EvidenceOwner::Component { path } => EvidenceOwner::Component {
                            path: mapped(path, paths),
                        },
                    };
                    output.push(ResourceEvidence {
                        path: path.into(),
                        owner,
                    });
                }
            }
        }
    }
    output.sort_by(|left, right| {
        mokly_model::review_order::resource_key(left)
            .cmp(&mokly_model::review_order::resource_key(right))
    });
    output.dedup();
    Ok(output)
}

pub(crate) fn css_urls(bytes: &[u8], source: &str, aliases: &BTreeMap<String, String>) -> Vec<u8> {
    let Ok(text) = str::from_utf8(bytes) else {
        return bytes.to_vec();
    };
    material_urls::css(text, source, aliases).into_bytes()
}
