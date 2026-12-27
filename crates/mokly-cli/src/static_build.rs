//! CLI composition between rendered catalogues, static assembly, and transactions.

use std::cell::RefCell;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config::relative;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::normalize_warnings;
use mokly_compare::comparison_steps::Step;
use mokly_model::output::artifact::{Artifact, File};
use mokly_model::output::upload::Publication;
use mokly_model::output::upload_fields::ConfigPath;
use mokly_static::assembly::{Assembler, Assembly};
use mokly_static::assembly_pass::PassChanges;
use mokly_static::changes::PublicationInput;
use mokly_static::error;
use mokly_static::fingerprint::InputTree;
use mokly_static::transaction::Transaction;

use crate::build::{BuildChanges, BuildError, BuildService, BuildSummary, strict_count};
use crate::cancellation::Cancellation;
use crate::grammar::Build;
use crate::pre_installation;
use crate::redaction::{Message, SafeText};
use crate::static_build_stage::{ProtectedStage, StaticCancellation, static_result};

/// One-shot phase reporting shared by build and publish.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Phase {
    /// Load the configuration once.
    Configuration,
    /// Prepare and render every current document.
    Rendering,
    /// Resolve the selected comparison.
    Comparing(String),
    /// Assemble and write the completed output.
    Writing,
    /// Validate and compress immutable upload bytes.
    PreparingUpload,
    /// Run exchange v1.
    Uploading,
}

/// Completed documents and planned documents in one render pass.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RenderCount {
    /// Number of documents that completed their capture job.
    pub done: usize,
    /// Number of documents in this side's render plans.
    pub total: usize,
}

/// Phase notifications contain no source payloads or secrets.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = PhasesMock))]
pub trait Phases: Send + Sync {
    /// Complete the earlier phase and begin this phase.
    fn start(&self, phase: Phase);
    /// Show the current comparison step beside the label of the running phase.
    fn step(&self, step: Step);
    /// Record the newest document count of the running phase or step.
    fn render_count(&self, count: RenderCount);
    /// Emit consumer diagnostics through the same terminal owner. Mokly's
    /// own words are fixed parts, and sidecar text is input.
    fn diagnostic(&self, message: &Message);
    /// Emit a formatted stdout note under the phase reporter lock.
    fn note(&self, message: &SafeText);
    /// Print validation warnings before installation and before a summary.
    fn warnings(&self, warnings: &[mokly_catalogue::diagnostic::Warning]);
    /// Report the retained comparison result and historical diagnostics.
    fn changes(&self, changes: &BuildChanges);
}

/// Render lifecycle drained before installation, even on failure.
/// Stopping first means no sidecar runs during installation, and a stop failure fails
/// the build while the earlier output is still in place.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = DrainMock))]
pub trait Drain: Send + Sync {
    /// Release the idle sidecars after a comparison view pass.
    fn release_idle(&self);
    /// Stop render work and sidecars before the transaction's commit point.
    fn stop(&self) -> Result<(), BuildError>;
}

/// Static command inputs that do not belong to the render graph.
pub struct Request<'a> {
    /// Invocation directory.
    pub cwd: &'a Path,
    /// Already loaded configuration.
    pub config: &'a ResolvedConfig,
    /// Normalized build grammar.
    pub options: &'a Build,
    /// Exact matching viewer package bytes.
    pub viewer: Vec<File>,
    /// Publication metadata context, excluding browser identity.
    pub publication: Option<PublicationContext>,
}

/// Checked upload identity, pinned before the render.
pub struct PublicationContext {
    /// Git identity of the checkout.
    pub identity: Publication,
    /// Configuration path from the Git root.
    pub config_path: ConfigPath,
}

/// Wall clock read only at publication metadata finalization.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = TimestampMock))]
pub trait Timestamp: Send + Sync {
    /// UTC with exact millisecond precision.
    fn now(&self) -> String;
}

/// Unified build pipeline used by both public verbs.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = StaticBuildMock))]
pub trait StaticBuild: Send + Sync {
    /// Install output and return the very same immutable artifact.
    fn build(
        &self,
        request: Request<'_>,
        transaction: &mut dyn Transaction,
    ) -> Result<(Artifact, BuildSummary), BuildError>;
}

/// CLI-owned composition of independent static and render services.
pub struct Builder {
    /// Complete catalogue rendering.
    pub render: Arc<dyn BuildService>,
    /// Output projection from the generation.
    pub assembler: Arc<dyn Assembler>,
    /// Exact read set from config, discovery, graph, and closure.
    pub inputs: Arc<dyn InputTree>,
    /// Signals shared by all phases.
    pub cancellation: Arc<dyn Cancellation>,
    /// Sidecar lifecycle.
    pub drain: Arc<dyn Drain>,
    /// Publication finalization clock.
    pub timestamp: Arc<dyn Timestamp>,
    /// Command output phases.
    pub phases: Arc<dyn Phases>,
}

impl StaticBuild for Builder {
    fn build(
        &self,
        request: Request<'_>,
        transaction: &mut dyn Transaction,
    ) -> Result<(Artifact, BuildSummary), BuildError> {
        let recovery_path = transaction.recovery_path().to_owned();
        let result = pre_installation::settle(
            self.prepare(&request, transaction),
            self.cancellation.as_ref(),
        );
        let stopped = self.drain.stop();
        let result = match (result, stopped) {
            (Ok(value), Ok(())) => Ok(value),
            (Err(primary), Err(shutdown)) => Err(BuildError::Shutdown {
                primary: Box::new(primary),
                shutdown: Box::new(shutdown),
            }),
            (Err(error), Ok(())) | (Ok(_), Err(error)) => Err(error),
        };
        let _protection = self
            .cancellation
            .protect_output()
            .ok_or(BuildError::Cancelled)?;
        match result {
            Ok((artifact, summary)) => {
                static_result(transaction.install(&StaticCancellation(self.cancellation.clone())))?;
                Ok((artifact, summary))
            }
            Err(primary) => match transaction.abandon() {
                Ok(()) => Err(primary),
                Err(cleanup) => Err(BuildError::Cleanup {
                    primary: Box::new(primary),
                    cleanup: Box::new(cleanup),
                    path: recovery_path,
                }),
            },
        }
    }
}

impl Builder {
    fn prepare(
        &self,
        request: &Request<'_>,
        transaction: &mut dyn Transaction,
    ) -> Result<(Artifact, BuildSummary), BuildError> {
        let excluded = vec![transaction.output().into()];
        static_result(self.inputs.begin(request.config, &excluded))?;
        self.phases.start(Phase::Rendering);
        let mut stage = ProtectedStage {
            transaction,
            root: &request.config.repo_root,
            cancellation: self.cancellation.clone(),
        };
        let rendered = self
            .render
            .prepare(request.cwd, request.options, Some(&mut stage))?;
        if rendered.views.is_some() {
            self.drain.release_idle();
        } else {
            stage.protect(rendered.generation.as_ref())?;
        }
        self.phases.warnings(&rendered.summary.warnings);
        if !matches!(rendered.summary.changes, BuildChanges::Disabled) {
            self.phases.changes(&rendered.summary.changes);
        }
        self.phases.start(Phase::Writing);
        let publication = request
            .publication
            .as_ref()
            .map(|context| PublicationInput {
                identity: context.identity.clone(),
                config_path: context.config_path.clone(),
                exported_at: self.timestamp.now(),
            });
        let warnings = RefCell::new(Vec::new());
        let assembly = Assembly {
            config: request.config,
            generation: rendered.generation.as_ref(),
            config_path: relative(&request.config.file, &request.config.repo_root),
            viewer: request.viewer.clone(),
            publication,
            warnings: &|warning| warnings.borrow_mut().push(warning),
        };
        let artifact = match (rendered.views, &rendered.summary.changes) {
            (Some(views), BuildChanges::Ready(result)) => {
                self.assembler
                    .assemble_pass(assembly, views, PassChanges::Ready(result))
            }
            (Some(views), BuildChanges::Unavailable { base_ref, .. }) => self
                .assembler
                .assemble_pass(assembly, views, PassChanges::Unavailable(base_ref)),
            (None, BuildChanges::Unavailable { base_ref, .. }) => {
                let writer = stage.writer()?;
                self.assembler.assemble(assembly, writer, Some(base_ref))
            }
            (None, BuildChanges::Disabled) => {
                let writer = stage.writer()?;
                self.assembler.assemble(assembly, writer, None)
            }
            _ => Err(error::InternalError::IncompleteDocuments.into()),
        };
        let mut warnings = warnings.into_inner();
        normalize_warnings(&mut warnings);
        if artifact.is_ok() && request.options.strict && strict_count(&warnings) > 0 {
            return Err(BuildError::Strict { warnings });
        }
        if !warnings.is_empty() {
            self.phases.warnings(&warnings);
        }
        let artifact = static_result(artifact)?;
        static_result(self.inputs.verify())?;
        Ok((artifact, rendered.summary))
    }
}

#[cfg(test)]
#[path = "_tests_/static_build/mod.rs"]
mod tests;
