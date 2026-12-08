//! Check cancellation around the retained Changes result and its warning policy.

use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Warning;
use mokly_compare::base_render::{WorkingBase, selected_base};
use mokly_compare::build_comparison::PassSink;
use mokly_compare::comparison_types::{ComparisonResult, ViewKey, ViewSink};
use mokly_compare::error::Error;
use mokly_graph::cache::Artifact;
use mokly_graph::error::{GraphError, InternalError};
use mokly_static::assembly_pass::ViewOutput;
use mokly_static::error;

use crate::build::{BuildChanges, BuildError, CatalogueBuild, PassStage, PassViews, PreparedBuild};
use crate::build_prepare::PreparedHead;
use crate::changes_diagnostics;
use crate::grammar::Build;

/// The outcome of the classification of a build with Changes.
enum Classified {
    /// The comparison completed and settled its Changes.
    Settled(Box<PreparedBuild>),
    /// The base preparation made Changes unavailable, before any head view rendered.
    Unavailable(Box<UnavailableBase>),
}

/// A base preparation whose failure the base failure policy accepted.
struct UnavailableBase {
    /// The prepared head, which the head-only view pass still reads and writes.
    head: PreparedHead,
    /// The accepted failure.
    source: Error,
    /// The warnings of the base preparation.
    warnings: Vec<Warning>,
}

impl CatalogueBuild {
    /// Compare the head with its base. When the base preparation makes Changes unavailable,
    /// `changes.classify` ends first, and the head-only view pass runs directly under
    /// `output.write`. The base warnings and the unavailable outcome settle after the pass.
    pub(crate) fn compare_head(
        &self,
        head: PreparedHead,
        options: &Build,
        mut stage: Option<&mut dyn PassStage>,
    ) -> Result<PreparedBuild, BuildError> {
        let UnavailableBase {
            head,
            source,
            warnings,
        } = match self.classify_changes(head, options, &mut stage)? {
            Classified::Settled(prepared) => return Ok(*prepared),
            Classified::Unavailable(unavailable) => *unavailable,
        };
        let (generation, mut rendered, views) = self.write_head(&head, stage)?;
        self.checkpoint()?;
        rendered.warnings.extend(warnings);
        let changes =
            self.settle_changes(&head.config, options, Err(source), &mut rendered.warnings)?;
        self.checkpoint()?;
        Ok(head.complete(generation, rendered, changes, views))
    }

    /// Prepare the base and run the comparison pass. A base failure that the policy accepts
    /// ends the span with `ok` and returns the head for its head-only pass. Any other base
    /// failure validates the head with no writes and fails the build.
    #[tracing::instrument(name = "changes.classify", skip_all, fields(status = "error"))]
    fn classify_changes(
        &self,
        head: PreparedHead,
        options: &Build,
        stage: &mut Option<&mut dyn PassStage>,
    ) -> Result<Classified, BuildError> {
        self.checkpoint()?;
        let mut warnings = Vec::new();
        let selection = self.changes.prepare_build(
            WorkingBase {
                config: &head.config,
                base: options.common.base.as_deref(),
                head: head.generation.as_ref(),
                install_scripts: options.common.base_install_scripts_override(),
            },
            &mut warnings,
        );
        self.checkpoint()?;
        let (generation, mut rendered, comparison, views) = match selection {
            Ok(base) => {
                let unsupported = || GraphError::Internal(InternalError::ViewPassUnsupported);
                let after = head
                    .generation
                    .view_pass_session()
                    .ok_or_else(|| head.error(unsupported()))?;
                let before = base.generation().view_pass_session().ok_or_else(|| {
                    BuildError::Comparison {
                        base_ref: selected_base(&head.config, options.common.base.as_deref())
                            .into(),
                        source: Box::new(Error::Graph {
                            source: unsupported(),
                        }),
                        warnings: warnings.clone(),
                    }
                })?;
                let views = if let Some(stage) = stage.as_deref_mut() {
                    let writer = stage.open(head.generation.as_ref())?;
                    let output =
                        ViewOutput::new(writer, head.generation.clone(), base.generation().clone())
                            .map_err(|source| BuildError::Static { source })?;
                    Some(PassViews::with_base(output))
                } else {
                    None
                };
                let sink: &dyn PassSink = views
                    .as_ref()
                    .map_or(&NoOutput as &dyn PassSink, |views| views);
                let (rendered, compared) = base
                    .compare(&before, &after, sink)
                    .map_err(|source| head.error(source))?;
                (head.generation.clone(), rendered, compared, views)
            }
            Err(source) => {
                let base = selected_base(&head.config, options.common.base.as_deref());
                if changes_diagnostics::unavailable(&source, base).is_some() {
                    tracing::Span::current().record("status", "ok");
                    return Ok(Classified::Unavailable(Box::new(UnavailableBase {
                        head,
                        source,
                        warnings,
                    })));
                }
                let rendered = head
                    .generation
                    .render_all()
                    .map_err(|source| head.error(source))?;
                (head.generation.clone(), rendered, Err(source), None)
            }
        };
        self.checkpoint()?;
        rendered.warnings.extend(warnings);
        let changes =
            self.settle_changes(&head.config, options, comparison, &mut rendered.warnings)?;
        self.checkpoint()?;
        tracing::Span::current().record("status", "ok");
        Ok(Classified::Settled(Box::new(
            head.complete(generation, rendered, changes, views),
        )))
    }

    pub(crate) fn settle_changes(
        &self,
        config: &ResolvedConfig,
        options: &Build,
        comparison: mokly_compare::error::Result<ComparisonResult>,
        warnings: &mut Vec<Warning>,
    ) -> Result<BuildChanges, BuildError> {
        let source = match comparison {
            Ok(result) => {
                warnings.extend(result.warnings.iter().cloned());
                return Ok(BuildChanges::Ready(Arc::new(result)));
            }
            Err(source) => stage_write(source)?,
        };
        if self.inputs.is_some()
            && let Some(path) = changed_input(&source)
        {
            return Err(BuildError::Static {
                source: error::Error::InputsChanged { path: path.into() },
            });
        }
        if let Some(inputs) = &self.inputs
            && let Err(source) = inputs.verify()
        {
            return Err(BuildError::Static { source });
        }
        warnings.extend(changes_diagnostics::warnings(&source));
        let base_ref = selected_base(config, options.common.base.as_deref());
        changes_diagnostics::unavailable(&source, base_ref).ok_or_else(|| BuildError::Comparison {
            base_ref: base_ref.into(),
            source: Box::new(source),
            warnings: warnings.clone(),
        })
    }
}

impl ViewSink for PassViews {
    fn view(
        &self,
        key: ViewKey,
        before: Option<(&str, &Artifact)>,
        after: Option<(&str, &Artifact)>,
    ) -> mokly_compare::error::Result<()> {
        self.output.view(key, before, after)
    }
}

impl PassSink for PassViews {
    fn discard_comparison(&self) -> mokly_compare::error::Result<()> {
        self.output.discard_comparison()
    }
}

/// The in-memory build reports the same comparison without a private stage.
pub(crate) struct NoOutput;

impl ViewSink for NoOutput {
    fn view(
        &self,
        _: ViewKey,
        _: Option<(&str, &Artifact)>,
        _: Option<(&str, &Artifact)>,
    ) -> mokly_compare::error::Result<()> {
        Ok(())
    }
}

impl PassSink for NoOutput {
    fn discard_comparison(&self) -> mokly_compare::error::Result<()> {
        Ok(())
    }
}

/// Fail with `BuildError::Static` when a stage write failed, and return every other comparison
/// error unchanged.
pub(crate) fn stage_write(failure: Error) -> Result<Error, BuildError> {
    match failure {
        Error::ViewOutput { source } => match source.downcast::<error::Error>() {
            Ok(source) => Err(BuildError::Static { source: *source }),
            Err(source) => Ok(Error::ViewOutput { source }),
        },
        other => Ok(other),
    }
}

fn changed_input(error: &Error) -> Option<&Path> {
    match error {
        Error::Base { source, .. } => changed_input(source),
        Error::SourceFailure { source } => changed_input(source),
        Error::Graph {
            source: GraphError::InputsChanged { path },
        } => Some(path),
        _ => None,
    }
}
