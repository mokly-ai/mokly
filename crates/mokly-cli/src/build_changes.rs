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
use mokly_model::public_metadata::ChangesStatus;
use mokly_static::assembly_pass::ViewOutput;
use mokly_static::changes::ChangeState;
use mokly_static::error;

use crate::build::{BuildChanges, BuildError, CatalogueBuild, PassStage, PreparedBuild};
use crate::build_prepare::PreparedHead;
use crate::changes_diagnostics;
use crate::grammar::Build;

impl CatalogueBuild {
    #[tracing::instrument(name = "changes.classify", skip_all, fields(status = "error"))]
    pub(crate) fn compare_head(
        &self,
        head: PreparedHead,
        options: &Build,
        stage: Option<&mut dyn PassStage>,
    ) -> Result<PreparedBuild, BuildError> {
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
                let views = if let Some(stage) = stage {
                    let writer = stage.open(head.generation.as_ref())?;
                    let output =
                        ViewOutput::new(writer, head.generation.clone(), base.generation().clone())
                            .map_err(|source| BuildError::Static { source })?;
                    Some(output)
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
                let (generation, rendered) =
                    if changes_diagnostics::unavailable(&source, base).is_some() {
                        self.capture_head(&head)?
                    } else {
                        let rendered = head
                            .generation
                            .render_all()
                            .map_err(|source| head.error(source))?;
                        (head.generation.clone(), rendered)
                    };
                (generation, rendered, Err(source), None)
            }
        };
        self.checkpoint()?;
        rendered.warnings.extend(warnings);
        let changes =
            self.settle_changes(&head.config, options, comparison, &mut rendered.warnings)?;
        self.checkpoint()?;
        tracing::Span::current().record("status", "ok");
        Ok(head.complete(generation, rendered, changes, views))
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
            Err(Error::ViewOutput { source }) => match source.downcast::<error::Error>() {
                Ok(source) => return Err(BuildError::Static { source: *source }),
                Err(source) => Error::ViewOutput { source },
            },
            Err(source) => source,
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

/// The in-memory build reports the same comparison without a private stage.
struct NoOutput;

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

impl ChangeState for BuildChanges {
    fn status(&self) -> ChangesStatus {
        match self {
            Self::Disabled => ChangesStatus::Disabled,
            Self::Ready(_) => ChangesStatus::Ready,
            Self::Unavailable { .. } => ChangesStatus::Unavailable,
        }
    }
    fn base(&self) -> Option<&str> {
        match self {
            Self::Disabled => None,
            Self::Ready(result) => Some(&result.snapshot.base_ref),
            Self::Unavailable { base_ref, .. } => Some(base_ref),
        }
    }
    fn ready(&self) -> Option<&ComparisonResult> {
        match self {
            Self::Ready(result) => Some(result),
            _ => None,
        }
    }
}
