//! One catalogue-wide comparison engine for build, Serve, and static projection.

use std::mem;
use std::sync::Arc;
use std::sync::atomic::Ordering;

use mokly_css::attribution;
use mokly_css::parsed_cache::ParsedCssCache;
use mokly_graph::types::RenderGeneration;
use mokly_model::catalogue::EntryContent;
use mokly_model::review::{ReviewDiagnostic, ReviewResultV8, ReviewState};
use mokly_model::review_order;

use crate::comparison_attribution::{self, ViewInput};
use crate::comparison_error::CompareResult;
use crate::comparison_policy::UncapturedPreparation;
use crate::comparison_types::{Comparison, ComparisonCounts, ComparisonRequest, ComparisonResult};
use crate::comparison_views;
use crate::error::Result;
use crate::implementation::{self, OwnImpact};
use crate::move_context::RenderedMoves;
use crate::move_inventory;
use crate::move_types::MoveDetector;
use crate::resource_memo::{Memo, ResourceMemo};
use crate::reuse_collection::Collection;
use crate::reuse_digest;
use crate::use_case_impact;
use crate::validation_head::Head;
use crate::{affected, entry_classification, review_projection, root_impact, snapshots};

/// Injected move policy and byte-bounded parse cache. It retains no parsed view set.
pub struct Engine {
    /// Deterministic kind-aware move detector.
    pub moves: Arc<dyn MoveDetector>,
    /// Parsed stylesheets shared by content across both sides and every path.
    pub css: Arc<dyn ParsedCssCache>,
}

impl Comparison for Engine {
    #[tracing::instrument(name = "review.compare-views", skip_all, fields(status = "error", views = tracing::field::Empty, admitted_views = 0u64, unchanged = tracing::field::Empty, changed = tracing::field::Empty, ignored_only = tracing::field::Empty))]
    fn compare_prepared(
        &self,
        request: &ComparisonRequest,
        before: Arc<dyn RenderGeneration>,
        after: Arc<dyn RenderGeneration>,
    ) -> Result<ComparisonResult> {
        self.compare_captured(request, before, after)
    }
}

impl Engine {
    /// Classify after the caller validated and captured the base. The head is a
    /// build capture, or an original generation that receives complete head validation.
    pub(crate) fn compare_captured(
        &self,
        request: &ComparisonRequest,
        before: Arc<dyn RenderGeneration>,
        after: Arc<dyn RenderGeneration>,
    ) -> Result<ComparisonResult> {
        self.compare_reusing(request, before, after, None, UncapturedPreparation::Workers)
    }

    /// Compare with the caller's reuse state and uncaptured-input policy.
    pub(crate) fn compare_reusing(
        &self,
        request: &ComparisonRequest,
        before: Arc<dyn RenderGeneration>,
        after: Arc<dyn RenderGeneration>,
        mut reuse: Option<&mut Collection>,
        preparation: UncapturedPreparation,
    ) -> Result<ComparisonResult> {
        if let Some(reuse) = &mut reuse {
            let previous = reuse
                .previous
                .as_ref()
                .and_then(|classification| classification.fact_id());
            let current = reuse
                .candidate
                .as_ref()
                .and_then(|classification| classification.fact_id());
            let head = Head::new(
                after.clone(),
                reuse.resident.clone(),
                previous,
                current,
                reuse.previous.is_some(),
            );
            let validated = after.validate_head(&head).compare();
            reuse.work.validation_documents = head.documents.load(Ordering::Relaxed);
            reuse.work.validation_reused = head.reused.load(Ordering::Relaxed);
            reuse.work.validation_walks = head.walks.load(Ordering::Relaxed);
            validated?;
            reuse.resident.with_optional([current, None], |arenas| {
                if let Some(arena) = arenas[0] {
                    arena.finish_inputs();
                }
            });
            *reuse
                .probes
                .documents
                .lock()
                .unwrap_or_else(|error| error.into_inner()) = head
                .proofs
                .into_inner()
                .unwrap_or_else(|error| error.into_inner());
        } else {
            after.render_all().compare()?;
        }
        let before_model = &before.catalogue().model;
        let after_model = &after.catalogue().model;
        let memo: Arc<dyn ResourceMemo> = Arc::new(Memo::new(
            before.clone(),
            after.clone(),
            self.css.clone(),
            16 * 1024 * 1024,
        ));
        let before_plans = move_inventory::index(before.as_ref());
        let after_plans = move_inventory::index(after.as_ref());
        let pairing = self.moves.pair(
            before_model,
            after_model,
            &RenderedMoves::new(
                before.clone(),
                after.clone(),
                &before_plans,
                &after_plans,
                memo.clone(),
            ),
        )?;
        let paths = pairing.paths(before_model, after_model);
        if let Some(reuse) = &mut reuse {
            reuse.paths = reuse_digest::digest(&paths);
        }
        let pairs = comparison_views::collect(
            &pairing,
            [before.clone(), after.clone()],
            &paths,
            memo.as_ref(),
            [&before_plans, &after_plans],
            reuse,
            preparation,
        )?;
        let mut warnings: Vec<_> = before
            .catalogue()
            .warnings
            .iter()
            .filter(|warning| matches!(warning.code, "base-dependencies" | "base-conversion"))
            .cloned()
            .collect();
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
                &paths,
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
                &paths,
            ));
        }
        impact.extend(instance_proofs.iter().map(|proof| proof.component.clone()));
        implementation::include(&mut entries, &instance_proofs, &own_impact);
        use_case_impact::propagate(
            &mut entries,
            &pairing.entries,
            before_model,
            after_model,
            &paths,
        );
        let (affected, affected_lookups) =
            affected::collect(&usages, &impact, &pairing, before_model, after_model);
        let mut review = ReviewResultV8 {
            schema_version: 8,
            base_commit: request.base_commit.clone(),
            entries: review_projection::entries(&entries, &pairing, before_model, after_model),
            affected,
            diagnostics: pairing
                .diagnostics
                .iter()
                .map(|message| ReviewDiagnostic {
                    message: message.clone(),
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
        Ok(ComparisonResult {
            resource_work: memo.work(),
            affected_lookups,
            warnings,
            review,
            snapshot,
            entries,
            pairing,
            counts,
            before,
            after,
        })
    }
}

#[cfg(test)]
#[path = "_tests_/prepared_base_tests.rs"]
mod prepared_base_tests;
