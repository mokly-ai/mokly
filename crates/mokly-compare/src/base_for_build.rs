//! Pin and prepare a base for a single static comparison pass.

use std::sync::Arc;

use mokly_catalogue::config::relative;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::{Warning, normalize_warnings};
use mokly_graph::session::Session;
use mokly_graph::types::{RenderGeneration, RenderSummary};
use mokly_model::material::catalogue_key;

use crate::base_classification::{BasePreparation, base_error};
use crate::base_render::{Changes, selected_base};
use crate::base_retention::BaseRetentionRequest;
use crate::base_selection::PinnedBase;
use crate::build_comparison::{CompletedPass, PassFailure, PassInput, PassSink};
use crate::comparison_closing::preparation_warnings;
use crate::comparison_steps::{Step, Steps};
use crate::comparison_types::{Comparison, ComparisonRequest, ComparisonResult};
use crate::error::{Error, Result};
use crate::ignored_modules;

/// Working inputs shared by base preparation and retained Serve classification.
pub struct WorkingBase<'a> {
    /// Resolved working configuration.
    pub config: &'a ResolvedConfig,
    /// Explicit base ref override, if supplied.
    pub base: Option<&'a str>,
    /// Prepared working graph, including its dependency evidence.
    pub head: &'a dyn RenderGeneration,
    /// Explicit lifecycle scripts override, if supplied.
    pub install_scripts: Option<bool>,
}

impl WorkingBase<'_> {
    pub(crate) fn retention<'a>(&'a self, selected: &'a PinnedBase) -> BaseRetentionRequest<'a> {
        BaseRetentionRequest {
            selected,
            working_config: self.config,
            head: self.head,
            install_scripts: self
                .install_scripts
                .or_else(|| {
                    self.config
                        .input
                        .review
                        .as_ref()
                        .and_then(|review| review.base_install_scripts)
                })
                .unwrap_or(false),
        }
    }

    pub(crate) fn comparison(&self, selected: &PinnedBase) -> ComparisonRequest {
        ComparisonRequest {
            base_ref: selected.reference.clone(),
            base_commit: selected.commit.to_string(),
            catalogue_identity: catalogue_key(&relative(&self.config.file, &self.config.repo_root)),
        }
    }
}

/// A pinned base ready for the static stream to validate its views.
pub struct BuildBase {
    request: ComparisonRequest,
    prepared: BasePreparation,
    comparison: Arc<dyn Comparison>,
    steps: Arc<dyn Steps>,
}

impl BuildBase {
    /// Expose the prepared historical graph to the stage's document writer.
    pub fn generation(&self) -> &Arc<dyn RenderGeneration> {
        &self.prepared.base.generation
    }

    /// The warnings of the base files that could not be read, which a comparison result
    /// also holds. A head failure gives no comparison result.
    pub fn source_warnings(&self) -> Vec<Warning> {
        self.prepared.failures.warnings()
    }

    /// Compare, validate, and reduce both sides. Head failure takes precedence.
    pub fn compare(
        &self,
        before: &Session,
        after: &Session,
        sink: &dyn PassSink,
    ) -> mokly_graph::error::Result<(RenderSummary, Result<ComparisonResult>)> {
        let CompletedPass { head, comparison } = self.comparison.compare_pass(PassInput {
            request: &self.request,
            before,
            after,
            steps: self.steps.as_ref(),
            sink,
            source_failures: self.prepared.failures.as_ref(),
        })?;
        let result = match comparison {
            Ok(mut result) => {
                result.warnings.extend(self.source_warnings());
                normalize_warnings(&mut result.warnings);
                Ok(result)
            }
            Err(failure) => Err(self.pass_error(failure)),
        };
        Ok((head, result))
    }

    fn pass_error(&self, failure: PassFailure) -> Error {
        let source = match failure {
            PassFailure::Base(source) => Error::Graph { source },
            PassFailure::Source(source) => Error::SourceFailure { source },
            PassFailure::Comparison(source) => return source,
        };
        base_error(
            &self.request.base_commit,
            self.prepared.base.scripts_off,
            source,
        )
    }
}

impl Changes {
    pub(crate) fn select_base(
        &self,
        working: &WorkingBase<'_>,
        warnings: &mut Vec<Warning>,
    ) -> Result<Arc<PinnedBase>> {
        self.steps.step(Step::Reading);
        let selected = match &self.pinned {
            Some(pinned) => pinned.clone(),
            None => self.lookup.pin(
                &working.config.repo_root,
                selected_base(working.config, working.base),
            )?,
        };
        warnings.extend(ignored_modules::warnings(
            selected.repository.as_ref(),
            working.config,
            working.head,
        )?);
        Ok(selected)
    }

    pub(crate) fn prepare_for_build(
        &self,
        working: WorkingBase<'_>,
        warnings: &mut Vec<Warning>,
    ) -> Result<BuildBase> {
        let selected = self.select_base(&working, warnings)?;
        let span = tracing::info_span!("review.base-tree", action = "prepare", status = "error");
        let _scope = span.enter();
        let prepared = self.prepare_selected_base(
            &working.retention(&selected),
            Arc::new(PreparationSteps(self.steps.clone())),
            Some(warnings),
        )?;
        span.record("status", "ok");
        warnings.extend(preparation_warnings(prepared.base.generation.as_ref()));
        Ok(BuildBase {
            request: working.comparison(&selected),
            prepared,
            comparison: self.comparison.clone(),
            steps: self.steps.clone(),
        })
    }
}

struct PreparationSteps(Arc<dyn Steps>);

impl Steps for PreparationSteps {
    fn step(&self, step: Step) {
        if step != Step::Rendering {
            self.0.step(step);
        }
    }
}
