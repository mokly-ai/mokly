//! Assemble a static catalogue directly into its private stage.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::Warning;
use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::projection_index;
use mokly_compare::projection_workspace::WorkspaceProjection;
use mokly_graph::policy::{FilePolicy, PublicPolicy};
use mokly_graph::types::RenderGeneration;
use mokly_model::deployment::DeploymentFileV1;
use mokly_model::namespace;
use mokly_model::output::artifact::{Artifact, File};
use mokly_model::projection::{self, Publication, ViewKey};
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::usage::CatalogueUsage;
use mokly_model::{projection_usage, shell, versions};
use mokly_source_interface::error::SourceError;

use crate::assembly_pass::{PassChanges, ViewOutput, WrittenViews};
use crate::changes::PublicationInput;
use crate::comparison_pass_files::BeforeFiles;
use crate::error::{Error, InternalError, Result};
use crate::fingerprint::{InputTree, source};
use crate::identity;
use crate::live_build::LiveBuild;
use crate::stage_writer::StageWriter;
use crate::{assembly_views, comparison_details, comparison_output, resource_bytes};

/// Inputs pinned by the command; the comparison adapter supplies its complete generation.
pub struct Assembly<'a> {
    /// Configured source boundary.
    pub config: &'a ResolvedConfig,
    /// One complete validated generation.
    pub generation: &'a dyn RenderGeneration,
    /// Repository-relative configuration identity.
    pub config_path: String,
    /// Exact built package inventory.
    pub viewer: Vec<File>,
    /// Publication identity, excluded from browser identity.
    pub publication: Option<PublicationInput>,
    /// Browser compile of the head, when any part can produce live views.
    pub live: Option<&'a LiveBuild>,
    /// Receive file-size warnings through the command's warning path.
    pub warnings: &'a dyn Fn(Warning),
}

/// Non-pure output assembly boundary, consumed through dyn at the command root.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = AssemblerMock))]
pub trait Assembler: Send + Sync {
    /// Write a head-only build. A base ref is present when Changes is unavailable.
    fn assemble(
        &self,
        input: Assembly<'_>,
        writer: StageWriter,
        unavailable_base: Option<&str>,
    ) -> Result<Artifact>;
    /// Finish a stage whose views have already written their documents.
    fn assemble_pass(
        &self,
        input: Assembly<'_>,
        views: ViewOutput,
        changes: PassChanges<'_>,
    ) -> Result<Artifact>;
}

/// Graph-driven writer. Source reads use the generation's captured source boundary.
pub struct CatalogueAssembler {
    /// Captured source digests and confined reads shared with preparation and rendering.
    pub tree: Arc<dyn InputTree>,
}

impl Assembler for CatalogueAssembler {
    #[tracing::instrument(name = "output.stage", skip_all, err)]
    fn assemble(
        &self,
        input: Assembly<'_>,
        writer: StageWriter,
        unavailable_base: Option<&str>,
    ) -> Result<Artifact> {
        self.write(
            input,
            writer,
            Documents {
                written: None,
                base: unavailable_base,
                comparison: None,
            },
        )
    }

    #[tracing::instrument(name = "output.stage", skip_all, err)]
    fn assemble_pass(
        &self,
        input: Assembly<'_>,
        views: ViewOutput,
        changes: PassChanges<'_>,
    ) -> Result<Artifact> {
        let (
            writer,
            WrittenViews {
                documents,
                before,
                live,
            },
        ) = views.finish();
        let (base, comparison) = match changes {
            PassChanges::Ready(result) => (
                result.snapshot.base_ref.as_str(),
                Some((result, before.ok_or(InternalError::IncompleteDocuments)?)),
            ),
            PassChanges::Unavailable(base) => (base, None),
        };
        self.write(
            Assembly {
                live: live.as_deref(),
                ..input
            },
            writer,
            Documents {
                written: Some(documents),
                base: Some(base),
                comparison,
            },
        )
    }
}

struct Documents<'a> {
    written: Option<BTreeMap<String, CatalogueUsage>>,
    base: Option<&'a str>,
    comparison: Option<(&'a ComparisonResult, BeforeFiles)>,
}

impl CatalogueAssembler {
    fn write(
        &self,
        input: Assembly<'_>,
        mut writer: StageWriter,
        documents: Documents<'_>,
    ) -> Result<Artifact> {
        let model = &input.generation.catalogue().model;
        if model.entries.is_empty() {
            return Err(Error::Empty);
        }
        let mut keys = Vec::new();
        for plan in input.generation.plans().values() {
            let entry = &model.entries[plan.entry];
            keys.push(ViewKey {
                path: entry.metadata.path.clone(),
                viewport: plan.viewport,
                color_scheme: plan.color_scheme,
                key: plan.key.0.clone(),
            });
        }
        let changes = documents.comparison.as_ref().map(|(result, _)| *result);
        let changes_status = match (changes, documents.base) {
            (Some(_), _) => ChangesStatus::Ready,
            (None, Some(_)) => ChangesStatus::Unavailable,
            (None, None) => ChangesStatus::Disabled,
        };
        let state = Publication {
            config_path: input.config_path.clone(),
            deployment_id: "0".repeat(64),
            revision: 0,
            changes_status,
            base: documents.base.map(str::to_owned),
            live_generation: None,
        };
        let mut index =
            tracing::info_span!("index.build").in_scope(|| projection::index(model, &keys, &state));
        let mut details = projection::pending_details(model, &index, &keys);
        let stub = shell::html(&index.identity.title);
        for path in ["index.html", "404.html"] {
            writer.write(path, &stub)?;
        }
        for entry in &model.entries {
            writer.write(&format!("view/{}/index.html", entry.metadata.path), &stub)?;
        }
        for file in &input.viewer {
            writer.write(&file.path, &file.bytes)?;
        }
        if let Some(mut written) = documents.written {
            assembly_views::apply_staged(input.generation, &mut details, &mut written)?;
        } else {
            assembly_views::write(input.generation, &mut details, &writer, input.live)?;
        }
        if let Some(live) = input.live {
            live.write(&mut writer, &mut index)?;
        }
        for route in input.generation.resource_routes() {
            writer.checkpoint()?;
            let path = namespace::generated(&route);
            let bytes =
                resource_bytes::generated(input.generation, &route, &path)?.ok_or_else(|| {
                    Error::Invalid {
                        path: route.clone(),
                    }
                })?;
            writer.write(&path, &bytes)?;
        }
        let policy: &dyn PublicPolicy = &match FilePolicy::new(
            self.tree.clone(),
            input.config,
            &model.sources,
            BTreeMap::new(),
            Some(writer.directory()),
        ) {
            Ok(policy) => policy.with_document_resources(&model.entries),
            Err(source) => {
                return Err(Error::Render {
                    source: Box::new(source),
                });
            }
        };
        for path in input.generation.public_files() {
            writer.checkpoint()?;
            let file = match policy.recheck(&path) {
                Ok(file) => file,
                Err(_) => return Err(Error::Invalid { path }),
            };
            let expected = self.tree.captured_digest(&file.absolute)?;
            let mut stream = match self.tree.open_stream(&file.absolute) {
                Err(SourceError::Changed { path }) => return Err(Error::InputsChanged { path }),
                Err(error) if error.is_vanished() || error.is_symlink_error() => {
                    return Err(Error::InputsChanged {
                        path: file.absolute,
                    });
                }
                result => source(result)?,
            };
            writer.write_stream(
                &format!("static/{path}"),
                &file.absolute,
                &expected,
                stream.as_mut(),
            )?;
        }
        let references = details
            .iter()
            .map(|(path, detail)| (path.clone(), detail))
            .collect();
        for (path, workspace) in projection_usage::workspaces(&references, &index) {
            if let Some(detail) = details.get_mut(&path) {
                detail.workspace = Some(workspace);
            }
        }
        if let Some((changes, before)) = documents.comparison {
            projection_index::apply(&mut index, changes);
            comparison_details::project(
                &mut details,
                changes,
                WorkspaceProjection::with_before_usage(changes, &before.usage),
                writer.cancellation().as_ref(),
            )?;
            comparison_output::Output {
                index: &mut index,
                current_details: &mut details,
                stage: &mut writer,
                stub: &stub,
                config_path: &input.config_path,
                viewer: &input.viewer,
            }
            .append(changes, before)?;
        }
        let metadata = input
            .publication
            .as_ref()
            .map(|publication| publication.metadata(changes))
            .transpose()?;
        identity::finalize(
            &mut index,
            &details,
            &mut writer,
            input.generation,
            input.warnings,
        )?;
        writer.write(
            &namespace::viewer("deployment.json"),
            &identity::json(&DeploymentFileV1 {
                schema_version: versions::DEPLOYMENT_FILE,
                deployment_id: index.deployment_id.clone(),
            }),
        )?;
        writer.finish(metadata)
    }
}
