//! Prepare the head graph and run the head-only view pass of builds without Changes.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Warning;
use mokly_graph::error::GraphError;
use mokly_graph::types::{RenderGeneration, RenderSummary};
use mokly_model::axes::EntryKind;

use crate::build::{
    BuildChanges, BuildError, BuildSummary, CatalogueBuild, PassStage, PassViews, PreparedBuild,
    strict_count,
};
use crate::grammar::Build;

pub(crate) struct PreparedHead {
    pub(crate) config: ResolvedConfig,
    pub(crate) generation: Arc<dyn RenderGeneration>,
    pub(crate) warnings: Vec<Warning>,
    pub(crate) counts: BTreeMap<EntryKind, usize>,
}

impl CatalogueBuild {
    pub(crate) fn prepare_head(
        &self,
        cwd: &Path,
        options: &Build,
    ) -> Result<PreparedHead, BuildError> {
        self.checkpoint()?;
        let config = match self.config.load(cwd, options.common.config.as_deref()) {
            Ok(config) => config,
            Err(source) => return Err(BuildError::Catalogue { source }),
        };
        self.checkpoint()?;
        let output = mokly_static::location::output(&config, options.out.as_deref());
        let prepared = match self.catalogue.prepare(&config, Some(&output)) {
            Ok(prepared) => prepared,
            Err(source) => return Err(BuildError::Catalogue { source }),
        };
        self.checkpoint()?;
        let graph = match self.graphs.create(&config) {
            Ok(graph) => graph,
            Err(source) => {
                return Err(BuildError::Rendering {
                    source: Box::new(source),
                    warnings: prepared.warnings,
                });
            }
        };
        self.checkpoint()?;
        let generation = match graph.prepare(config.clone(), prepared.clone(), Some(&output)) {
            Ok(generation) => generation,
            Err(source) => {
                return Err(BuildError::Rendering {
                    source: Box::new(source),
                    warnings: prepared.warnings,
                });
            }
        };
        self.checkpoint()?;
        if let Some(inputs) = &self.inputs {
            let catalogue = generation.catalogue();
            let empty = BTreeMap::new();
            let digests = catalogue
                .javascript
                .generation
                .as_ref()
                .map_or(&empty, |generation| &generation.module_digests);
            if let Err(source) =
                inputs.capture(&config.repo_root, &catalogue.model.sources, digests)
            {
                return Err(BuildError::Static { source });
            }
        }
        let mut counts = BTreeMap::new();
        for entry in &prepared.model.entries {
            *counts.entry(entry.content.kind()).or_default() += 1;
        }
        Ok(PreparedHead {
            config,
            generation,
            warnings: prepared.warnings,
            counts,
        })
    }

    #[cfg_attr(
        not(test),
        expect(
            dead_code,
            reason = "builds run the head-only view pass; Milestone 5 of the head-only builds plan deletes the head capture"
        )
    )]
    pub(crate) fn capture_head(
        &self,
        head: &PreparedHead,
    ) -> Result<(Arc<dyn RenderGeneration>, RenderSummary), BuildError> {
        let generation = match self.changes.capture_head(head.generation.clone()) {
            Ok(generation) => generation,
            Err(mokly_compare::error::Error::Graph { source }) => {
                return Err(BuildError::Rendering {
                    source: Box::new(source),
                    warnings: head.warnings.clone(),
                });
            }
            Err(source) => {
                return Err(BuildError::Rendering {
                    source: Box::new(mokly_graph::error::GraphError::Internal(
                        mokly_graph::error::InternalError::Provider {
                            source: Box::new(source),
                        },
                    )),
                    warnings: head.warnings.clone(),
                });
            }
        };
        let rendered = match generation.render_all() {
            Ok(summary) => summary,
            Err(source) => {
                return Err(BuildError::Rendering {
                    source: Box::new(source),
                    warnings: head.warnings.clone(),
                });
            }
        };
        Ok((generation, rendered))
    }

    pub(crate) fn attempt(
        &self,
        cwd: &Path,
        options: &Build,
        stage: Option<&mut dyn PassStage>,
    ) -> Result<PreparedBuild, BuildError> {
        let head = self.prepare_head(cwd, options)?;
        let prepared = if options.no_changes {
            let (generation, rendered, views) = self.write_head(&head, stage)?;
            self.checkpoint()?;
            tracing::info_span!("changes.classify", status = "ok")
                .in_scope(|| head.complete(generation, rendered, BuildChanges::Disabled, views))
        } else {
            self.compare_head(head, options, stage)?
        };
        self.checkpoint()?;
        prepared.strict(options.strict)
    }
}

impl PreparedHead {
    pub(crate) fn error(&self, source: GraphError) -> BuildError {
        BuildError::Rendering {
            source: Box::new(source),
            warnings: self.warnings.clone(),
        }
    }

    pub(crate) fn complete(
        self,
        generation: Arc<dyn RenderGeneration>,
        mut summary: RenderSummary,
        changes: BuildChanges,
        views: Option<PassViews>,
    ) -> PreparedBuild {
        mokly_catalogue::diagnostic::normalize_warnings(&mut summary.warnings);
        PreparedBuild {
            config: self.config,
            generation,
            summary: BuildSummary {
                changes,
                documents: summary.documents,
                counts: self.counts,
                warnings: summary.warnings,
            },
            views,
        }
    }
}

impl PreparedBuild {
    pub(crate) fn strict(self, strict: bool) -> Result<Self, BuildError> {
        if strict && strict_count(&self.summary.warnings) > 0 {
            return Err(BuildError::Strict {
                warnings: self.summary.warnings,
            });
        }
        Ok(self)
    }
}
