//! One catalogue-wide comparison engine for build, Serve, and static projection.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::Ordering;

use mokly_css::parsed_cache::ParsedCssCache;
use mokly_graph::types::{RenderGeneration, RenderSummary};

use crate::build_head_pass::HeadPassInput;
use crate::comparison_error::CompareResult;
use crate::comparison_policy::UncapturedPreparation;
use crate::comparison_types::{Comparison, ComparisonRequest, ComparisonResult};
use crate::comparison_views;
use crate::error::Result;
use crate::move_context::RenderedMoves;
use crate::move_inventory;
use crate::move_inventory::PlanIndex;
use crate::move_types::{MoveDetector, Pairing};
use crate::resource_memo::{Memo, ResourceMemo};
use crate::reuse_collection::Collection;
use crate::validation_head::Head;

/// Injected move policy and byte-bounded parse cache. It retains no parsed view set.
pub struct Engine {
    /// Deterministic kind-aware move detector.
    pub moves: Arc<dyn MoveDetector>,
    /// Parsed stylesheets shared by content across both sides and every path.
    pub css: Arc<dyn ParsedCssCache>,
}

/// The inputs shared by the ordered view stream and its closing work.
pub(crate) struct ComparisonPlan<'a> {
    pub(crate) memo: Arc<dyn ResourceMemo>,
    pub(crate) plans: [PlanIndex<'a>; 2],
    pub(crate) pairing: Pairing,
    pub(crate) paths: BTreeMap<String, String>,
}

impl Comparison for Engine {
    fn compare_pass(
        &self,
        input: crate::build_comparison::PassInput<'_>,
    ) -> mokly_graph::error::Result<crate::build_comparison::CompletedPass> {
        self.run_view_pass(input)
    }

    fn head_pass(&self, input: HeadPassInput<'_>) -> Result<RenderSummary> {
        self.run_head_pass(input)
    }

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
    /// Prepare shared move and document inputs after complete head validation.
    pub(crate) fn plan_comparison<'a>(
        &self,
        [before, after]: [&'a Arc<dyn RenderGeneration>; 2],
    ) -> Result<ComparisonPlan<'a>> {
        let before_model = &before.catalogue().model;
        let after_model = &after.catalogue().model;
        let memo: Arc<dyn ResourceMemo> = Arc::new(Memo::new(
            Arc::clone(before),
            Arc::clone(after),
            self.css.clone(),
            16 * 1024 * 1024,
        ));
        let before_plans = move_inventory::index(before.as_ref());
        let after_plans = move_inventory::index(after.as_ref());
        let pairing = self.moves.pair(
            before_model,
            after_model,
            &RenderedMoves::new(
                Arc::clone(before),
                Arc::clone(after),
                &before_plans,
                &after_plans,
                memo.clone(),
            ),
        )?;
        let paths = pairing.paths(before_model, after_model);
        Ok(ComparisonPlan {
            memo,
            plans: [before_plans, after_plans],
            pairing,
            paths,
        })
    }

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
        let ComparisonPlan {
            memo,
            plans,
            pairing,
            paths,
        } = self.plan_comparison([&before, &after])?;
        let pairs = comparison_views::collect(
            &pairing,
            [before.clone(), after.clone()],
            &paths,
            memo.as_ref(),
            plans.each_ref(),
            reuse,
            (preparation, None),
        )?;
        Ok(self.finish_comparison(
            request,
            [before, after],
            pairing,
            &paths,
            memo.as_ref(),
            pairs,
        ))
    }
}

#[cfg(test)]
#[path = "_tests_/prepared_base_tests.rs"]
mod prepared_base_tests;
