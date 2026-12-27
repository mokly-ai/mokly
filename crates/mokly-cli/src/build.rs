//! Catalogue validation, comparison, and preparation for static output.

use std::collections::BTreeMap;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_catalogue::config::ConfigLoader;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::{Warning, normalize_warnings};
use mokly_catalogue::error::CatalogueError;
use mokly_catalogue::preparation::CatalogueBuilder;
use mokly_compare::base_render::ChangesService;
use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::error::Error;
use mokly_graph::error::{GraphError, InternalError};
use mokly_graph::types::{GraphFactory, RenderGeneration};
use mokly_model::axes::EntryKind;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::runtime_diagnostic::BUILD_CANCELLED;
use thiserror::Error;

use crate::build_output::warning_records;
use crate::cancellation::Cancellation;
use crate::changes_output::ChangeDiagnostic;
use crate::grammar::Build;
use crate::pre_installation;

/// The tag at the start of the text of each [`BuildError`] of a build.
pub const TAG: Fixed = fixed!("[mokly-cli/build] ");
/// The words before the base ref of [`BuildError::Comparison`].
pub const COMPARISON: Fixed = fixed!("comparison against ");
/// The words after the base ref of [`BuildError::Comparison`].
pub const COMPARISON_FAILED: Fixed = fixed!(" failed");
/// The text before the cause of [`BuildError::Comparison`].
pub const COMPARISON_CAUSE: Fixed = fixed!(": ");
/// The words before the base ref of [`BuildError::Git`].
pub const GIT_FAILED: Fixed = fixed!("Git information could not be read for ");
/// The text before the cause of [`BuildError::Git`].
pub const GIT_CAUSE: Fixed = fixed!(": ");
/// The words between the two failures of [`BuildError::Shutdown`].
pub const SHUTDOWN_FAILED: Fixed = fixed!("; render shutdown failed: ");
/// The words between the two failures of [`BuildError::Cleanup`].
pub const CLEANUP_FAILED: Fixed = fixed!("; output cleanup failed: ");

/// The detail of an unavailable viewer package: the step that fixes it.
pub(crate) const VIEWER_UNAVAILABLE: Fixed =
    fixed!("Build or reinstall the matching @mokly/viewer package.");

/// Catalogue counts and warnings of one validated attempt.
#[derive(Clone, Debug)]
pub struct BuildSummary {
    /// In-memory Changes result retained for static output.
    pub changes: BuildChanges,
    /// Complete rendered view, page, and document count.
    pub documents: usize,
    /// Counts come only from the validated catalogue model, including variants.
    pub counts: BTreeMap<EntryKind, usize>,
    /// All sorted and deduplicated warnings from this attempt.
    pub warnings: Vec<Warning>,
}

/// Typed build failure. The warnings of a `build` or `publish` attempt travel beside
/// it in [`BuildAttempt`].
#[derive(Debug, Error)]
pub enum BuildError {
    /// Git or internal comparison failure aborts output publication.
    #[error(
        "{}{}{base_ref:?}{}{}{source}",
        TAG,
        COMPARISON,
        COMPARISON_FAILED,
        COMPARISON_CAUSE
    )]
    Comparison {
        /// Selected authored or default ref.
        base_ref: String,
        /// Original comparison failure.
        source: Box<Error>,
    },
    /// A watched candidate changes settings owned by the running sidecar pool.
    #[error("[mokly-cli/serve] {setting} changed. Restart Serve to apply this setting.")]
    RestartRequired {
        /// Fixed process-level setting.
        setting: Fixed,
    },
    /// A signal stopped work before installation; the original diagnostic remains.
    #[error("{}{source}", TAG)]
    Interrupted {
        /// Primary failure before any earlier output moved.
        source: Box<BuildError>,
    },
    /// The build failed and stopping render workers also failed.
    #[error("{}{primary}{}{shutdown}", TAG, SHUTDOWN_FAILED)]
    Shutdown {
        /// Original failure, including a classified cancellation.
        primary: Box<BuildError>,
        /// Independent render shutdown failure.
        shutdown: Box<BuildError>,
    },
    /// Transaction cleanup failed after an earlier command error.
    #[error("{}{primary}{}{cleanup}", TAG, CLEANUP_FAILED)]
    Cleanup {
        /// Original typed command failure.
        primary: Box<BuildError>,
        /// Typed cleanup failure; never a sidecar error.
        cleanup: Box<mokly_static::error::Error>,
        /// Exact retained operation path.
        path: PathBuf,
    },
    /// The matching viewer package is unavailable.
    #[error("{}{}", TAG, VIEWER_UNAVAILABLE)]
    Viewer,
    /// Static output or its recovery failed.
    #[error("{}{source}", TAG)]
    Static {
        /// Typed output failure, including both recovery causes.
        source: mokly_static::error::Error,
    },
    /// Comparison history could not be resolved.
    #[error("{}{}{base}{}{source}", TAG, GIT_FAILED, GIT_CAUSE)]
    Git {
        /// Selected reference.
        base: String,
        /// Bounded Git failure.
        source: mokly_git::error::Error,
    },
    /// The command was interrupted before successful completion.
    #[error("{}{}", TAG, BUILD_CANCELLED)]
    Cancelled,
    /// Graph preparation or complete view rendering failed.
    #[error("{}rendering failed: {source}", TAG)]
    Rendering {
        /// Original typed render failure.
        source: Box<GraphError>,
        /// Warnings that Serve preparation already raised.
        warnings: Vec<Warning>,
    },
    /// Config loading or catalogue preparation failed.
    #[error("{}catalogue preparation failed: {source}", TAG)]
    Catalogue {
        /// Original typed catalogue failure.
        source: CatalogueError,
    },
    /// Strict validation counted at least one warning.
    #[error("{}{} build warning(s) with --strict", TAG, strict_count(.warnings))]
    Strict {
        /// Every sorted warning of the attempt, counted or not.
        warnings: Vec<Warning>,
    },
}

/// Warnings that fail `--strict`: every producer except `base-dependencies`, which only prints.
pub(crate) fn strict_count(warnings: &[Warning]) -> usize {
    warnings
        .iter()
        .filter(|warning| warning.code != "base-dependencies")
        .count()
}

/// The one strict decision of an attempt, over its complete warning list.
pub(crate) fn check_strict(strict: bool, warnings: &[Warning]) -> Result<(), BuildError> {
    if strict && strict_count(warnings) > 0 {
        return Err(BuildError::Strict {
            warnings: warnings.to_vec(),
        });
    }
    Ok(())
}

/// The preparation of one `build` or `publish` attempt. The warnings are beside the
/// outcome, so no failure can drop them.
pub struct BuildAttempt {
    /// The prepared build, or the failure that ended the preparation.
    pub outcome: Result<PreparedBuild, BuildError>,
    /// Every warning that the preparation gave, sorted and deduplicated.
    pub warnings: Vec<Warning>,
}

impl BuildAttempt {
    /// The counts and warnings of a validation that writes no output.
    pub fn summary(self, strict: bool) -> Result<BuildSummary, BuildError> {
        let prepared = self.outcome?;
        check_strict(strict, &self.warnings)?;
        Ok(BuildSummary {
            changes: prepared.changes,
            documents: prepared.documents,
            counts: prepared.counts,
            warnings: self.warnings,
        })
    }
}

/// Complete render retained for output assembly without reloading the catalogue.
pub struct PreparedBuild {
    /// Resolved configuration used by the generation.
    pub config: ResolvedConfig,
    /// Render graph with complete documents and authored closure.
    pub generation: Arc<dyn RenderGeneration>,
    /// In-memory Changes result retained for static output.
    pub changes: BuildChanges,
    /// Complete rendered view, page, and document count.
    pub documents: usize,
    /// Entry counts of the validated catalogue model.
    pub counts: BTreeMap<EntryKind, usize>,
    /// Provisional view files ready for closing assembly.
    pub views: Option<mokly_static::assembly_pass::ViewOutput>,
}

/// Opens a protected stage for the view pass.
pub trait PassStage {
    /// Protect the prepared sources and open a private output stage.
    fn open(
        &mut self,
        head: &dyn RenderGeneration,
    ) -> Result<mokly_static::stage_writer::StageWriter, BuildError>;
}

/// Build command service, consumed through `dyn BuildService` at the CLI root.
#[cfg_attr(test, unimock::unimock(api = BuildServiceMock))]
pub trait BuildService: Send + Sync {
    /// Keep the validated generation for static output assembly.
    fn prepare<'a>(
        &self,
        cwd: &'a Path,
        options: &'a Build,
        stage: Option<&'a mut dyn PassStage>,
    ) -> BuildAttempt;
    /// Discover and validate the catalogue in memory, with no file writes.
    fn run(&self, cwd: &Path, options: &Build) -> Result<BuildSummary, BuildError>;
}

/// Build coordinator with injected config and catalogue boundaries.
pub struct CatalogueBuild {
    /// Shared base preparation and comparison service.
    pub changes: Arc<dyn ChangesService>,
    /// Static builds capture all explicit inputs before document callbacks run.
    pub inputs: Option<Arc<dyn mokly_static::fingerprint::InputTree>>,
    /// Cancellation state checked at every build phase.
    pub cancellation: Arc<dyn Cancellation>,
    /// Data-only configuration loader.
    pub config: Arc<dyn ConfigLoader>,
    /// Source discovery and validation.
    pub catalogue: Arc<dyn CatalogueBuilder>,
    /// Resolved-configuration graph composition root.
    pub graphs: Arc<dyn GraphFactory>,
}

impl BuildService for CatalogueBuild {
    fn run(&self, cwd: &Path, options: &Build) -> Result<BuildSummary, BuildError> {
        self.prepare(cwd, options, None).summary(options.strict)
    }

    fn prepare<'a>(
        &self,
        cwd: &'a Path,
        options: &'a Build,
        stage: Option<&'a mut dyn PassStage>,
    ) -> BuildAttempt {
        let mut warnings = Vec::new();
        let result = match catch_unwind(AssertUnwindSafe(|| {
            self.attempt(cwd, options, stage, &mut warnings)
        })) {
            Ok(result) => result,
            Err(_) => Err(rendering(GraphError::Internal(
                InternalError::PreparationPanicked,
            ))),
        };
        let outcome = pre_installation::settle(result, self.cancellation.as_ref());
        if let Err(error) = &outcome {
            warnings.extend(warning_records(error));
        }
        normalize_warnings(&mut warnings);
        BuildAttempt { outcome, warnings }
    }
}

/// A render failure of an attempt, which collects the earlier warnings itself.
pub(crate) fn rendering(source: GraphError) -> BuildError {
    BuildError::Rendering {
        source: Box::new(source),
        warnings: Vec::new(),
    }
}

impl CatalogueBuild {
    pub(crate) fn checkpoint(&self) -> Result<(), BuildError> {
        if self.cancellation.requested() {
            Err(BuildError::Cancelled)
        } else {
            Ok(())
        }
    }
}

#[cfg(test)]
#[path = "_tests_/build_tests.rs"]
mod build_tests;

#[cfg(test)]
#[path = "_tests_/build_capture_tests.rs"]
mod build_capture_tests;

/// Build computes Changes once and keeps the result for the static writer.
#[derive(Clone, Debug)]
pub enum BuildChanges {
    /// --no-changes starts no Git or comparison work.
    Disabled,
    /// Complete validated result and the same historical generation.
    Ready(Arc<ComparisonResult>),
    /// The current catalogue remains usable when historical sources fail validation.
    Unavailable {
        /// Effective configured or explicit base ref.
        base_ref: String,
        /// Full immutable historical commit.
        base_commit: String,
        /// Short reason for the unavailable completion line, in Mokly's own
        /// words.
        reason: Fixed,
        /// Preserved base validation diagnostic.
        diagnostics: Vec<ChangeDiagnostic>,
    },
}

#[cfg(test)]
#[path = "_tests_/changes_failure_tests.rs"]
mod changes_failure_tests;

#[cfg(test)]
#[path = "_tests_/changes_checkpoint_tests.rs"]
mod changes_checkpoint_tests;

#[cfg(test)]
#[path = "_tests_/build_strict_tests.rs"]
mod build_strict_tests;

#[cfg(test)]
#[path = "_tests_/build_warning_tests.rs"]
mod build_warning_tests;
