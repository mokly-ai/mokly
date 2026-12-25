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
use crate::resource_pairs::{self, ResourcePairs, component};
use crate::{material_urls, resource_occurrences, resource_pairing};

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

    /// Pair the files of a moved view, and tell whether both views load equal files. `paths`
    /// maps each base component path of an accepted move.
    pub(crate) fn pair(
        &mut self,
        memo: &dyn ResourceMemo,
        paths: &BTreeMap<String, String>,
    ) -> Result<bool> {
        let closures = [&self.before, &self.after];
        let aliases = resource_pairing::aliases(closures, memo)?;
        let occurrences = resource_occurrences::collect(closures, memo, &aliases, paths)?;
        self.pairs = ResourcePairs {
            aliases,
            occurrences: occurrences.found,
        };
        Ok(occurrences.equal)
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
    let Resources {
        before,
        after,
        pairs,
    } = input.resources;
    let mut output = Vec::new();
    for occurrence in &pairs.occurrences {
        let (left, right) = (&occurrence.before, &occurrence.after);
        let map =
            resource_pairs::address_map(&pairs.aliases, css.memo, [before, after], left, right)?;
        if resource_pairs::equal(css.memo, left, right, &map)? {
            continue;
        }
        if right.ends_with(".css") {
            let contexts = css.occurrence_contexts(occurrence);
            rule_evidence(css, observation, [left, right], &map, contexts)?;
            continue;
        }
        let [left, right] = &occurrence.owners;
        let left = left.as_ref().map(|owner| mapped(owner, input.paths));
        output
            .extend([left, right.clone()].map(|owner| resource_evidence(&occurrence.after, owner)));
    }
    let covered = pairs.covered();
    let mut candidates: BTreeMap<&str, Vec<Option<String>>> = BTreeMap::new();
    for resource in &before.evidence {
        let owner = component(&resource.owner);
        if !covered.contains(&(ReviewSide::Before, &resource.path, owner)) {
            let path = pairs.aliases.get(&resource.path).unwrap_or(&resource.path);
            let owner = owner.map(|owner| mapped(owner, input.paths));
            candidates.entry(path).or_default().push(owner);
        }
    }
    for resource in &after.evidence {
        let owner = component(&resource.owner);
        if !covered.contains(&(ReviewSide::After, &resource.path, owner)) {
            let owners = candidates.entry(&resource.path).or_default();
            owners.push(owner.map(str::to_owned));
        }
    }
    let inverse: BTreeMap<_, _> = pairs
        .aliases
        .iter()
        .map(|(before, after)| (after.as_str(), before.as_str()))
        .collect();
    for (path, owners) in candidates {
        let before_path = inverse.get(path).copied().unwrap_or(path);
        if css.memo.equal(before_path, path, &pairs.aliases)? {
            continue;
        }
        if path.ends_with(".css") {
            let contexts = css.contexts(path);
            rule_evidence(
                css,
                observation,
                [before_path, path],
                &pairs.aliases,
                contexts,
            )?;
        } else {
            output.extend(
                owners
                    .into_iter()
                    .map(|owner| resource_evidence(path, owner)),
            );
        }
    }
    output.sort_by(|left, right| {
        mokly_model::review_order::resource_key(left)
            .cmp(&mokly_model::review_order::resource_key(right))
    });
    output.dedup();
    Ok(output)
}

fn resource_evidence(path: &str, owner: Option<String>) -> ResourceEvidence {
    ResourceEvidence {
        path: path.into(),
        owner: owner.map_or(EvidenceOwner::Entry, |path| EvidenceOwner::Component {
            path,
        }),
    }
}

/// Match the rules that differ between two stylesheets in each of the documents `contexts`.
fn rule_evidence(
    css: &mut DocumentCss<'_>,
    observation: &mut PageObservation,
    [before, after]: [&str; 2],
    aliases: &BTreeMap<String, String>,
    contexts: BTreeSet<String>,
) -> Result<()> {
    let diff = css.memo.diff(before, after, aliases)?;
    if matches!(diff.as_ref(), rules::RuleDiff::Resolved { added, removed, changed } if added.is_empty() && removed.is_empty() && changed.is_empty())
    {
        return Ok(());
    }
    for context in contexts {
        let matches = css.matching(&context, &diff);
        let [left, right] = css.trees(&context);
        observation
            .rules
            .extend(observe(after, &matches, left, right));
    }
    Ok(())
}

pub(crate) fn css_urls(bytes: &[u8], source: &str, aliases: &BTreeMap<String, String>) -> Vec<u8> {
    let Ok(text) = str::from_utf8(bytes) else {
        return bytes.to_vec();
    };
    material_urls::css(text, source, aliases).into_bytes()
}
