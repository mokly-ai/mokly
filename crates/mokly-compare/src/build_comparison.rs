//! Compare uncaptured generations and close their local validation after the stream.

use std::cell::RefCell;
use std::collections::BTreeSet;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_graph::cache::Artifact;
use mokly_graph::error::{GraphError, InternalError};
use mokly_graph::session::Session;
use mokly_graph::types::{DocumentPlan, RenderGeneration, RenderSummary};
use mokly_graph::view_validation::ViewValidation;

use crate::comparison::{ComparisonPlan, Engine};
use crate::comparison_policy::UncapturedPreparation;
use crate::comparison_steps::{Step, Steps};
use crate::comparison_types::{ComparisonRequest, ComparisonResult, ViewKey, ViewSink};
use crate::comparison_views;
use crate::error::{Error, Result};
use crate::source_failures::SourceFailures;

/// Writes for compared and one-sided views of the same static operation.
pub trait PassSink: ViewSink {
    /// Discard the before generation while preserving provisional head writes.
    fn discard_comparison(&self) -> Result<()>;
}

/// The two prepared sessions and the static operation's ordered output.
pub struct PassInput<'a> {
    /// Immutable comparison identity shared with the catalogue-wide reducers.
    pub request: &'a ComparisonRequest,
    /// Historical generation prepared from the pinned source.
    pub before: &'a Session,
    /// Current generation prepared from the captured inputs.
    pub after: &'a Session,
    /// Comparison phase steps, including the closing comparison.
    pub steps: &'a dyn Steps,
    /// Provisional output that can accept either side on its own.
    pub sink: &'a dyn PassSink,
    /// Fatal Git failures take priority over the historical validation diagnostics.
    pub source_failures: &'a dyn SourceFailures,
}

/// A pass whose head validation succeeded, with a separate comparison outcome.
pub struct CompletedPass {
    /// Complete validated head summary, also used when the base fails.
    pub head: RenderSummary,
    /// Complete comparison or the error used by the build's base failure policy.
    pub comparison: std::result::Result<ComparisonResult, PassFailure>,
}

/// A failed comparison after the head has passed validation.
#[derive(Debug)]
pub enum PassFailure {
    /// Closing validation found an invalid base view or cross-view check.
    Base(GraphError),
    /// Historical source IO supplied a typed error during a view read.
    Source(Arc<Error>),
    /// Comparison or stage writes failed independently of either side's validation.
    Comparison(Error),
}

struct Side<'a> {
    session: &'a Session,
    validation: Arc<ViewValidation>,
}

impl Side<'_> {
    fn finish(&self) -> mokly_graph::error::Result<RenderSummary> {
        self.validation.finish(self.session)
    }

    fn validate_remaining(&self) {
        for route in self.session.plans().keys() {
            if !self.validation.recorded(route) {
                self.validation.read(self.session, route);
            }
        }
    }
}

struct Output<'a> {
    inner: &'a dyn PassSink,
    stopped: &'a AtomicBool,
    head_routes: RefCell<BTreeSet<String>>,
}

impl Output<'_> {
    fn write_head(&self, plan: &DocumentPlan, artifact: &Artifact) -> Result<()> {
        self.inner
            .view(key(plan), None, Some((&plan.route, artifact)))?;
        self.head_routes.borrow_mut().insert(plan.route.clone());
        Ok(())
    }
}

impl ViewSink for Output<'_> {
    fn view(
        &self,
        key: ViewKey,
        before: Option<(&str, &Artifact)>,
        after: Option<(&str, &Artifact)>,
    ) -> Result<()> {
        if self.stopped.load(Ordering::Acquire) {
            return Err(Error::Graph {
                source: InternalError::ViewValidationStopped.into(),
            });
        }
        self.inner.view(key, before, after)?;
        if let Some((route, _)) = after {
            self.head_routes.borrow_mut().insert(route.into());
        }
        Ok(())
    }
}

impl Engine {
    #[tracing::instrument(name = "review.compare-views", skip_all, fields(status = "error", views = tracing::field::Empty, admitted_views = 0u64, unchanged = tracing::field::Empty, changed = tracing::field::Empty, ignored_only = tracing::field::Empty))]
    pub(crate) fn run_view_pass(
        &self,
        input: PassInput<'_>,
    ) -> mokly_graph::error::Result<CompletedPass> {
        let PassInput {
            request,
            before,
            after,
            steps,
            sink,
            source_failures,
        } = input;
        let stopped = Arc::new(AtomicBool::new(false));
        let [base, head] = [before, after].map(|session| Side {
            session,
            validation: Arc::new(ViewValidation::new(stopped.clone())),
        });
        let output = Output {
            inner: sink,
            stopped: stopped.as_ref(),
            head_routes: RefCell::default(),
        };
        let originals: [Arc<dyn RenderGeneration>; 2] =
            [Arc::new(before.clone()), Arc::new(after.clone())];
        let sessions: [Arc<dyn RenderGeneration>; 2] = [&base, &head].map(|side| {
            Arc::new(side.session.for_view_pass(side.validation.clone()))
                as Arc<dyn RenderGeneration>
        });
        steps.step(Step::Rendering);
        let comparison = (|| {
            let plan = self.plan_comparison(originals.each_ref())?;
            let pairs = comparison_views::collect(
                &plan.pairing,
                sessions,
                &plan.paths,
                plan.memo.as_ref(),
                plan.plans.each_ref(),
                None,
                (UncapturedPreparation::Workers, Some(&output)),
            )?;
            write_unpaired_base(&plan, &base, &output)?;
            Ok((plan, pairs))
        })();

        let stage_failed = matches!(&comparison, Err(Error::ViewOutput { .. }));
        let recovering = !stage_failed
            && !head.validation.failed()
            && (base.validation.failed() || source_failures.failure().is_some());
        let mut head_writes = if recovering {
            sink.discard_comparison()
        } else {
            Ok(())
        };
        for plan in after.plans().values() {
            let write = recovering
                && head_writes.is_ok()
                && !head.validation.failed()
                && !output.head_routes.borrow().contains(&plan.route);
            if (write || !head.validation.recorded(&plan.route))
                && let Some(artifact) = head.validation.read(after, &plan.route)
                && write
            {
                head_writes = output.write_head(plan, &artifact);
            }
        }
        let head = head.finish()?;
        let comparison = (|| {
            head_writes.map_err(PassFailure::Comparison)?;
            if let Err(source @ Error::ViewOutput { .. }) = comparison {
                return Err(PassFailure::Comparison(source));
            }
            base.validate_remaining();
            let base_failure = base.finish().err();
            if let Some(failure) = source_failures
                .failure()
                .map(PassFailure::Source)
                .or_else(|| base_failure.map(PassFailure::Base))
            {
                if !recovering {
                    sink.discard_comparison().map_err(PassFailure::Comparison)?;
                    finish_head_pages(after, &output).map_err(PassFailure::Comparison)?;
                }
                return Err(failure);
            }
            let (
                ComparisonPlan {
                    memo,
                    pairing,
                    paths,
                    ..
                },
                pairs,
            ) = comparison.map_err(PassFailure::Comparison)?;
            steps.step(Step::Comparing);
            Ok(self.finish_comparison(
                request,
                originals.clone(),
                pairing,
                &paths,
                memo.as_ref(),
                pairs,
            ))
        })();
        Ok(CompletedPass { head, comparison })
    }
}

fn write_unpaired_base(
    plan: &ComparisonPlan<'_>,
    base: &Side<'_>,
    output: &Output<'_>,
) -> Result<()> {
    let paired: BTreeSet<_> = plan
        .pairing
        .entries
        .iter()
        .filter_map(|pair| pair.before)
        .collect();
    for plan in base
        .session
        .plans()
        .values()
        .filter(|plan| !paired.contains(&plan.entry))
    {
        let Some(artifact) = base.validation.read(base.session, &plan.route) else {
            return Err(Error::Graph {
                source: InternalError::ViewValidationStopped.into(),
            });
        };
        output.view(key(plan), Some((&plan.route, &artifact)), None)?;
    }
    Ok(())
}

fn finish_head_pages(after: &Session, output: &Output<'_>) -> Result<()> {
    for plan in after.plans().values() {
        if !output.head_routes.borrow().contains(&plan.route) {
            let artifact = after
                .validation_document(&plan.route)
                .map_err(|source| Error::Graph { source })?;
            output.write_head(plan, &artifact)?;
        }
    }
    Ok(())
}

fn key(plan: &DocumentPlan) -> ViewKey {
    ViewKey {
        viewport: plan.viewport,
        color_scheme: plan.color_scheme,
    }
}
