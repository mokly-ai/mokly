//! Check cancellation around the retained Changes result, and collect its warnings.

use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Warning;
use mokly_compare::base_render::{BuildBase, WorkingBase, selected_base};
use mokly_compare::build_comparison::PassSink;
use mokly_compare::comparison_types::{ComparisonResult, ViewKey, ViewSink};
use mokly_compare::error::Error;
use mokly_graph::cache::Artifact;
use mokly_graph::error::{GraphError, InternalError};
use mokly_graph::types::{RenderGeneration, RenderSummary};
use mokly_model::message_text::MessageText;
use mokly_static::assembly_pass::ViewOutput;
use mokly_static::error;

use crate::build::{BuildChanges, BuildError, CatalogueBuild, PassStage, PreparedBuild, rendering};
use crate::build_prepare::PreparedHead;
use crate::changes_output::ChangeDiagnostic;
use crate::codes::Code;
use crate::grammar::Build;
use crate::{changes_diagnostics, changes_policy, render_errors};

impl CatalogueBuild {
    #[tracing::instrument(name = "changes.classify", skip_all, fields(status = "error"))]
    pub(crate) fn compare_head(
        &self,
        head: PreparedHead,
        options: &Build,
        stage: Option<&mut dyn PassStage>,
        warnings: &mut Vec<Warning>,
    ) -> Result<PreparedBuild, BuildError> {
        self.checkpoint()?;
        let selection = self.changes.prepare_build(
            WorkingBase {
                config: &head.config,
                base: options.common.base.as_deref(),
                head: head.generation.as_ref(),
                install_scripts: options.common.base_install_scripts_override(),
            },
            warnings,
        );
        self.checkpoint()?;
        match selection {
            Ok(base) => {
                let result = self.compare_base(head, options, stage, &base, warnings);
                if result.is_err() {
                    warnings.extend(base.source_warnings());
                }
                result
            }
            Err(source) => {
                warnings.extend(changes_diagnostics::warnings(&source));
                let base = selected_base(&head.config, options.common.base.as_deref());
                let (generation, rendered) =
                    if changes_diagnostics::unavailable(&source, base).is_some() {
                        self.capture_head(&head)?
                    } else {
                        let rendered = head.generation.render_all().map_err(rendering)?;
                        (head.generation.clone(), rendered)
                    };
                self.settle_head(
                    head,
                    options,
                    (generation, rendered),
                    Err(source),
                    None,
                    warnings,
                )
            }
        }
    }

    fn compare_base(
        &self,
        head: PreparedHead,
        options: &Build,
        stage: Option<&mut dyn PassStage>,
        base: &BuildBase,
        warnings: &mut Vec<Warning>,
    ) -> Result<PreparedBuild, BuildError> {
        let unsupported = || GraphError::Internal(InternalError::ViewPassUnsupported);
        let after = head
            .generation
            .view_pass_session()
            .ok_or_else(|| rendering(unsupported()))?;
        let before =
            base.generation()
                .view_pass_session()
                .ok_or_else(|| BuildError::Comparison {
                    base_ref: selected_base(&head.config, options.common.base.as_deref()).into(),
                    source: Box::new(Error::Graph {
                        source: unsupported(),
                    }),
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
        let (rendered, compared) = base.compare(&before, &after, sink).map_err(rendering)?;
        let generation = head.generation.clone();
        self.settle_head(
            head,
            options,
            (generation, rendered),
            compared,
            views,
            warnings,
        )
    }

    fn settle_head(
        &self,
        head: PreparedHead,
        options: &Build,
        (generation, rendered): (Arc<dyn RenderGeneration>, RenderSummary),
        comparison: mokly_compare::error::Result<ComparisonResult>,
        views: Option<ViewOutput>,
        warnings: &mut Vec<Warning>,
    ) -> Result<PreparedBuild, BuildError> {
        self.checkpoint()?;
        warnings.extend(rendered.warnings);
        let changes = self.settle_changes(&head.config, options, comparison, warnings)?;
        self.checkpoint()?;
        tracing::Span::current().record("status", "ok");
        Ok(head.complete(generation, rendered.documents, changes, views))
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
                match self.inputs.as_ref().map(|inputs| inputs.verify_base()) {
                    None | Some(Ok(())) => return Ok(BuildChanges::Ready(Arc::new(result))),
                    Some(Err(error::Error::BaseChanged { path })) => Error::Base {
                        commit: result.snapshot.base_commit.clone(),
                        scripts_off: false,
                        source: Box::new(Error::Graph {
                            source: GraphError::base_changed(path),
                        }),
                    },
                    Some(Err(source)) => return Err(BuildError::Static { source }),
                }
            }
            Err(Error::ViewOutput { source }) => match source.downcast::<error::Error>() {
                Ok(source) => return Err(BuildError::Static { source: *source }),
                Err(source) => Error::ViewOutput { source },
            },
            Err(source) => source,
        };
        warnings.extend(changes_diagnostics::warnings(&source));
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
        let base_ref = selected_base(config, options.common.base.as_deref());
        let Some(mut changes) = changes_diagnostics::unavailable(&source, base_ref) else {
            return Err(BuildError::Comparison {
                base_ref: base_ref.into(),
                source: Box::new(source),
            });
        };
        if let BuildChanges::Unavailable {
            reason,
            diagnostics,
            ..
        } = &mut changes
            && *reason != changes_policy::CHANGED
            && let Some(inputs) = &self.inputs
            && let Err(error::Error::BaseChanged { path }) = inputs.verify_base()
        {
            let message = render_errors::base_changed(&MessageText::new(), &path);
            diagnostics.insert(
                0,
                ChangeDiagnostic {
                    code: Code::BuildInvalid,
                    message,
                },
            );
        }
        Ok(changes)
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
