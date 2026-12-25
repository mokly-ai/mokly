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
use crate::resource_pairs::ResourcePairs;
use crate::{material_urls, resource_pairing};

/// Per-pair closure evidence that counts, outside the ignore regions of both sides.
pub(crate) struct Resources {
    pub(crate) before: Closure,
    pub(crate) after: Closure,
    pub(crate) pairs: ResourcePairs,
}

impl Resources {
    /// Join the closures of both sides. `ignored` holds the ignore regions that hide their
    /// content, so the files of a region that one side lacks keep their evidence.
    pub(crate) fn join(closures: [Closure; 2], ignored: &BTreeSet<String>) -> Self {
        let [before, after] = closures.map(|closure| closure.without_ignored(ignored));
        Self {
            before,
            after,
            pairs: ResourcePairs::default(),
        }
    }

    /// Pair the files of a moved view, and tell whether each file of one side has a counterpart.
    pub(crate) fn pair(&mut self, memo: &dyn ResourceMemo) -> Result<bool> {
        let (pairs, complete) = resource_pairing::pair([&self.before, &self.after], memo)?;
        self.pairs = pairs;
        Ok(complete)
    }

    /// Whether each file of one side equals the file that takes its place.
    pub(crate) fn equal(&self, memo: &dyn ResourceMemo) -> Result<bool> {
        for (after, before) in self.pairs.compared([&self.before, &self.after]) {
            if !self.pairs.equal(memo, before, after)? {
                return Ok(false);
            }
        }
        Ok(true)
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
    let closures = [&resources.before, &resources.after];
    let mut output = Vec::new();
    for (path, before_path) in resources.pairs.compared(closures) {
        if resources.pairs.equal(css.memo, before_path, path)? {
            continue;
        }
        if path.ends_with(".css") {
            let aliases = resources
                .pairs
                .style_aliases(css.memo, closures, before_path, path)?;
            let diff = css.memo.diff(before_path, path, &aliases)?;
            if matches!(diff.as_ref(), rules::RuleDiff::Resolved { added, removed, changed } if added.is_empty() && removed.is_empty() && changed.is_empty())
            {
                continue;
            }
            let contexts = if resources.pairs.is_named(before_path, path) {
                css.pair_contexts(before_path, path)
            } else {
                css.contexts(path)
            };
            for context in contexts {
                let matches = css.matching(&context, &diff);
                let [left, right] = css.trees(&context);
                observation
                    .rules
                    .extend(observe(path, &matches, left, right));
            }
        } else {
            for (side, closure, paths) in [
                (ReviewSide::Before, &resources.before, input.paths),
                (ReviewSide::After, &resources.after, &BTreeMap::new()),
            ] {
                for resource in closure.evidence.iter().filter(|resource| {
                    resources
                        .pairs
                        .supplies((path, before_path), side, closure, resource)
                }) {
                    let owner = match &resource.owner {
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
