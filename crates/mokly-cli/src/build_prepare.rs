//! Prepare the head graph and capture it for builds that render head-only.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Warning;
use mokly_compare::error::Error;
use mokly_graph::error::{GraphError, InternalError};
use mokly_graph::types::{RenderGeneration, RenderSummary};
use mokly_model::axes::EntryKind;
use mokly_static::assembly_pass::ViewOutput;
use mokly_static::live_build::LiveBuild;

use crate::build::{BuildChanges, BuildError, CatalogueBuild, PassStage, PreparedBuild, rendering};
use crate::grammar::Build;

pub(crate) struct PreparedHead {
    pub(crate) config: ResolvedConfig,
    pub(crate) generation: Arc<dyn RenderGeneration>,
    pub(crate) counts: BTreeMap<EntryKind, usize>,
    pub(crate) live: Option<Arc<LiveBuild>>,
}

impl CatalogueBuild {
    pub(crate) fn prepare_head(
        &self,
        cwd: &Path,
        options: &Build,
        warnings: &mut Vec<Warning>,
    ) -> Result<PreparedHead, BuildError> {
        self.checkpoint()?;
        let config = match self.config.load(cwd, options.common.config.as_deref()) {
            Ok(config) => config,
            Err(source) => return Err(BuildError::Catalogue { source }),
        };
        self.checkpoint()?;
        let output = mokly_static::location::output(&config, options.out.as_deref());
        let prepared = match self
            .catalogue
            .prepare_with_warnings(&config, Some(&output), warnings)
        {
            Ok(prepared) => prepared,
            Err(source) => return Err(BuildError::Catalogue { source }),
        };
        warnings.extend(prepared.warnings.iter().cloned());
        self.checkpoint()?;
        let graph = self.graphs.create(&config).map_err(rendering)?;
        self.checkpoint()?;
        let generation = graph
            .prepare(config.clone(), prepared.clone(), Some(&output))
            .map_err(rendering)?;
        self.checkpoint()?;
        if let Some(inputs) = &self.inputs {
            let catalogue = generation.catalogue();
            warnings.extend(catalogue.warnings.iter().cloned());
            let empty = BTreeMap::new();
            let digests = catalogue
                .javascript
                .generation
                .as_ref()
                .map_or(&empty, |generation| &generation.module_digests);
            if let Err(source) = inputs.capture(
                &config.repo_root,
                &catalogue.model.sources,
                &catalogue.inventory.dependency_files,
                digests,
            ) {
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
            counts,
            live: None,
        })
    }

    pub(crate) fn capture_head(
        &self,
        head: &PreparedHead,
    ) -> Result<(Arc<dyn RenderGeneration>, RenderSummary), BuildError> {
        let generation = self
            .changes
            .capture_head(head.generation.clone())
            .map_err(|source| {
                rendering(match source {
                    Error::Graph { source } => source,
                    source => GraphError::Internal(InternalError::Provider {
                        source: Box::new(source),
                    }),
                })
            })?;
        let rendered = generation.render_all().map_err(rendering)?;
        Ok((generation, rendered))
    }

    pub(crate) fn attempt(
        &self,
        cwd: &Path,
        options: &Build,
        stage: Option<&mut dyn PassStage>,
        warnings: &mut Vec<Warning>,
    ) -> Result<PreparedBuild, BuildError> {
        let mut head = self.prepare_head(cwd, options, warnings)?;
        if let Some(pool) = stage.as_deref().and_then(PassStage::live_pool) {
            let config = head.config.clone();
            return LiveBuild::alongside(pool.as_ref(), &config, head.generation.clone(), |live| {
                head.live.clone_from(&live);
                let outcome = self.render_head(head, options, stage, warnings);
                if outcome.is_err()
                    && let Some(live) = live
                {
                    warnings.extend(live.warnings(&config));
                }
                outcome
            });
        }
        self.render_head(head, options, stage, warnings)
    }

    fn render_head(
        &self,
        head: PreparedHead,
        options: &Build,
        stage: Option<&mut dyn PassStage>,
        warnings: &mut Vec<Warning>,
    ) -> Result<PreparedBuild, BuildError> {
        let prepared = if options.no_changes {
            let (generation, rendered) = self.capture_head(&head)?;
            warnings.extend(rendered.warnings);
            self.checkpoint()?;
            tracing::info_span!("changes.classify", status = "ok").in_scope(|| {
                head.complete(generation, rendered.documents, BuildChanges::Disabled, None)
            })
        } else {
            self.compare_head(head, options, stage, warnings)?
        };
        self.checkpoint()?;
        Ok(prepared)
    }
}

impl PreparedHead {
    pub(crate) fn complete(
        self,
        generation: Arc<dyn RenderGeneration>,
        documents: usize,
        changes: BuildChanges,
        views: Option<ViewOutput>,
    ) -> PreparedBuild {
        PreparedBuild {
            config: self.config,
            generation,
            changes,
            documents,
            counts: self.counts,
            views,
            live: self.live,
        }
    }
}
