//! Reduce compared view facts to the catalogue-wide review and snapshot.

use std::collections::BTreeMap;
use std::mem;
use std::sync::Arc;

use mokly_catalogue::diagnostic::Warning;
use mokly_css::attribution;
use mokly_graph::types::RenderGeneration;
use mokly_model::catalogue::EntryContent;
use mokly_model::review::{ReviewDiagnostic, ReviewResultV8, ReviewState};
use mokly_model::review_order;

use crate::comparison::Engine;
use crate::comparison_attribution::{self, ViewInput};
use crate::comparison_types::{ComparisonCounts, ComparisonRequest, ComparisonResult};
use crate::comparison_views::PairViews;
use crate::implementation::{self, OwnImpact};
use crate::move_types::Pairing;
use crate::resource_memo::ResourceMemo;
use crate::{
    affected, entry_classification, review_projection, root_impact, snapshots, use_case_impact,
};

/// The warnings of a base catalogue that concern its preparation. The other ones belong to
/// the build of the base commit.
pub(crate) fn preparation_warnings(
    base: &dyn RenderGeneration,
) -> impl Iterator<Item = Warning> + '_ {
    base.catalogue()
        .warnings
        .iter()
        .filter(|warning| matches!(warning.code, "base-dependencies" | "base-conversion"))
        .cloned()
}

impl Engine {
    /// Finish the comparison while the caller's review.compare-views span is current.
    pub(crate) fn finish_comparison(
        &self,
        request: &ComparisonRequest,
        [before, after]: [Arc<dyn RenderGeneration>; 2],
        pairing: Pairing,
        paths: &BTreeMap<String, String>,
        memo: &dyn ResourceMemo,
        pairs: Vec<PairViews>,
    ) -> ComparisonResult {
        let before_model = &before.catalogue().model;
        let after_model = &after.catalogue().model;
        let mut warnings: Vec<_> = preparation_warnings(before.as_ref()).collect();
        for views in &pairs {
            warnings.extend(views.warnings.iter().cloned());
        }
        let mut attributed = attribution::attribute(
            pairs
                .iter()
                .flat_map(|views| views.views.iter().map(|view| &view.input.observation)),
        );
        let mut impact = mem::take(&mut attributed.changed_components);
        let mut instance_proofs = Vec::new();
        let mut own_impact = OwnImpact::default();
        let mut index = 0;
        let mut usages = Vec::new();
        let mut entries = Vec::new();
        for (pair, mut views) in pairing.entries.iter().zip(pairs) {
            let previous = pair.before.map(|index| &before_model.entries[index]);
            let current = pair.after.map(|index| &after_model.entries[index]);
            let entry = current.or(previous);
            let component = entry.and_then(|entry| {
                matches!(entry.content, EntryContent::Component { .. }).then(|| {
                    entry
                        .metadata
                        .variant_of
                        .as_ref()
                        .unwrap_or(&entry.metadata.path)
                        .clone()
                })
            });
            let same_inputs = root_impact::allows(
                previous,
                current,
                before.catalogue(),
                after.catalogue(),
                paths,
            );
            for view in &mut views.views {
                comparison_attribution::apply(
                    view,
                    ViewInput {
                        attributed: &attributed,
                        index,
                        component: component.as_deref(),
                        same_inputs,
                    },
                    &mut impact,
                    &mut own_impact,
                    &mut instance_proofs,
                );
                index += 1;
            }
            usages.append(&mut views.usage);
            entries.push(entry_classification::classify(
                pair,
                views,
                before_model,
                after_model,
                paths,
            ));
        }
        impact.extend(instance_proofs.iter().map(|proof| proof.component.clone()));
        implementation::include(&mut entries, &instance_proofs, &own_impact);
        use_case_impact::propagate(
            &mut entries,
            &pairing.entries,
            before_model,
            after_model,
            paths,
        );
        let affected = affected::collect(&usages, &impact, &pairing, before_model, after_model);
        let mut review = ReviewResultV8 {
            schema_version: 8,
            base_commit: request.base_commit.clone(),
            entries: review_projection::entries(&entries, &pairing, before_model, after_model),
            affected: affected.consumers,
            diagnostics: pairing
                .diagnostics
                .iter()
                .map(|message| ReviewDiagnostic {
                    message: message.joined(),
                })
                .collect(),
        };
        review_order::normalize(&mut review);
        let snapshot = snapshots::create(
            &request.catalogue_identity,
            &request.base_ref,
            &request.base_commit,
            before_model,
            after_model,
            &pairing,
            &entries,
        );
        let counts = ComparisonCounts {
            changes: snapshot.changed_entries.len(),
            moved: pairing.moves.len(),
            ignored_only: entries
                .iter()
                .filter(|entry| entry.state == ReviewState::IgnoredOnly)
                .count(),
        };
        tracing::debug!(
            target: "mokly_compare::comparison",
            changes = counts.changes,
            moved = counts.moved,
            ignored_only = counts.ignored_only,
            "comparison ready"
        );
        mokly_catalogue::diagnostic::normalize_warnings(&mut warnings);
        let (mut views, mut unchanged, mut changed, mut ignored_only) = (0u64, 0u64, 0u64, 0u64);
        for document in entries.iter().flat_map(|entry| &entry.documents) {
            views += 1;
            match document.state {
                ReviewState::Unchanged => unchanged += 1,
                ReviewState::IgnoredOnly => ignored_only += 1,
                ReviewState::Changed | ReviewState::Added | ReviewState::Removed => changed += 1,
            }
        }
        let span = tracing::Span::current();
        span.record("views", views);
        span.record("unchanged", unchanged);
        span.record("changed", changed);
        span.record("ignored_only", ignored_only);
        span.record("status", "ok");
        ComparisonResult {
            resource_work: memo.work(),
            affected_lookups: affected.lookups,
            affected_complete: affected.complete,
            warnings,
            review,
            snapshot,
            entries,
            pairing,
            counts,
            before,
            after,
        }
    }
}
