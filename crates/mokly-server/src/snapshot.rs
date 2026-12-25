//! Atomic public snapshot bytes and declared shell routes.

use std::collections::BTreeMap;
use std::ops::Deref;
use std::sync::Arc;

use mokly_compare::projection_index;
use mokly_graph::types::RenderGeneration;
use mokly_model::canonical;
use mokly_model::namespace::viewer;
use mokly_model::projection::{self, Publication};
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_detail::{LiveDescriptorV3, RenderCapability};
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::shell;

use crate::assets::File;
use crate::backend::Documents;
use crate::changes::Accepted;
use crate::detail_encoding::EncodedDetails;
use crate::detail_publication::RecentDetails;
use crate::error::Result;
use crate::evidence::{Completion, RenderRoute};
use crate::generation::Generation;
use crate::publication::PublicationWriter;
use crate::replacement;
use crate::revision::{RenderLease, RevisionLease};
use crate::revision_file::RevisionFile;

/// One immutable publication; replacement swaps this whole value.
#[derive(Clone)]
pub struct Snapshot {
    /// Accepted classification, replaced atomically with its public records.
    pub changes: Option<Arc<Accepted>>,
    /// Document keys used to retain proven usage across render generations.
    pub document_keys: BTreeMap<String, String>,
    /// Shared routes, assets, and backend for this generation.
    pub generation: Arc<Generation>,
    /// Typed payloads; their wire revision is supplied by this snapshot.
    pub details: BTreeMap<String, Arc<EntryDetail>>,
    /// Bounded shared detail records copied when a candidate is projected.
    pub recent_details: RecentDetails,
    /// Completed visual usage in this publication, including proven reuse.
    pub completed: BTreeMap<String, Completion>,
    /// Validity of live work admitted under this revision.
    pub lease: Arc<dyn RenderLease>,
    /// Parsed index for render and detail context.
    pub index: CatalogueReadModel,
    /// Shared canonical JSON payloads with a revision supplied at delivery.
    pub files: BTreeMap<String, RevisionFile>,
}

/// Result of checking and trying to install a projected rebuild.
pub enum RebuildInstall {
    /// The publication installed the candidate.
    Installed,
    /// The publication rejected the install, for example after a revision change.
    Conflict,
    /// A probe refusal changed the usage of a reused route after the projection, also when
    /// a later render passed the probe. The rebuild needs another projection.
    RefusedReuse,
}

impl Deref for Snapshot {
    type Target = Generation;
    fn deref(&self) -> &Generation {
        &self.generation
    }
}

impl Snapshot {
    /// Recheck reused usage and install against the given predecessor. The short
    /// probe record fence keeps a new verdict out of the interval before the swap.
    pub fn install_rebuild(
        self: &Arc<Self>,
        previous: &Self,
        writer: &dyn PublicationWriter,
    ) -> RebuildInstall {
        let _probe = previous
            .documents
            .probe_completions()
            .map(|probe| probe.lock());
        if self.completed.iter().any(|(route, completion)| {
            *completion == Completion::Ready && self.documents.reused_usage_changed(route)
        }) {
            return RebuildInstall::RefusedReuse;
        }
        if writer.replace(self.clone()) {
            RebuildInstall::Installed
        } else {
            RebuildInstall::Conflict
        }
    }

    /// Stamp an already validated candidate without projecting its generation again.
    pub fn at_revision(&self, revision: u64) -> Arc<Self> {
        let mut next = self.clone();
        next.index.revision = revision;
        next.lease = Arc::new(RevisionLease::default());
        Arc::new(next)
    }

    /// Materialize one detail with this publication's revision for typed consumers.
    pub fn detail(&self, path: &str) -> Option<EntryDetail> {
        self.details.get(path).map(|detail| {
            let mut detail = detail.as_ref().clone();
            detail.revision = Some(self.index.revision);
            detail
        })
    }
}

/// Purely projected state plus per-process identities.
pub struct SnapshotInput {
    /// Matching render and public-file backend.
    pub documents: Arc<dyn Documents>,
    /// Publication revision, starting at one in Serve.
    pub revision: u64,
    /// Configuration identity relative to the repository root.
    pub config_path: String,
    /// Configured base, without starting Git work.
    pub base: Option<String>,
    /// Loaded package assets.
    pub assets: BTreeMap<String, File>,
}

/// Publication factory, consumed through a trait at the CLI composition root.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = SnapshotFactoryMock))]
pub trait SnapshotFactory: Send + Sync {
    /// Build one complete publication without rendering any document.
    fn create(
        &self,
        generation: Arc<dyn RenderGeneration>,
        input: SnapshotInput,
    ) -> Result<Arc<Snapshot>>;
    /// Replace a render generation while retaining equal encoded detail payloads.
    fn replace(
        &self,
        generation: Arc<dyn RenderGeneration>,
        input: SnapshotInput,
        _previous: &Snapshot,
    ) -> Result<Arc<Snapshot>> {
        self.create(generation, input)
    }
}

/// Initial Serve publication factory, reused for source replacements.
pub struct Projector {
    /// Deployment identity chosen once at the process composition root.
    pub deployment_id: String,
    /// Render capability chosen once at the process composition root.
    pub render_token: String,
}

impl SnapshotFactory for Projector {
    fn create(
        &self,
        generation: Arc<dyn RenderGeneration>,
        input: SnapshotInput,
    ) -> Result<Arc<Snapshot>> {
        self.project(generation, input, None)
    }
    fn replace(
        &self,
        generation: Arc<dyn RenderGeneration>,
        input: SnapshotInput,
        previous: &Snapshot,
    ) -> Result<Arc<Snapshot>> {
        self.project(generation, input, Some(previous))
    }
}

impl Projector {
    fn project(
        &self,
        generation: Arc<dyn RenderGeneration>,
        input: SnapshotInput,
        previous: Option<&Snapshot>,
    ) -> Result<Arc<Snapshot>> {
        let keys = projection_index::keys(generation.as_ref());
        let live_generation = generation.generation_key().to_owned();
        let state = Publication {
            config_path: input.config_path,
            deployment_id: self.deployment_id.clone(),
            revision: input.revision,
            base: input.base,
            changes_status: ChangesStatus::Pending,
            live_generation: Some(live_generation.clone()),
        };
        let mut index = projection::index(&generation.catalogue().model, &keys, &state);
        let mut assets = input.assets;
        let mut files = BTreeMap::new();
        let document_keys = generation
            .plans()
            .iter()
            .map(|(route, plan)| (route.clone(), plan.key.0.clone()))
            .collect();
        let mut details = projection::pending_details(&generation.catalogue().model, &index, &keys);
        let completed = replacement::reuse_usage(
            &mut details,
            &index,
            &document_keys,
            input.documents.as_ref(),
            previous,
        );
        let mut recent_details = previous
            .map(|snapshot| snapshot.recent_details.clone())
            .unwrap_or_default();
        let details = replacement::encode_details(
            details,
            &mut index,
            previous,
            &mut recent_details,
            &mut files,
            &EncodedDetails,
            &input.documents,
        )?;
        files.insert(
            viewer("index.json"),
            RevisionFile::new(encode_index(&index)),
        );
        let render_token = self.render_token.clone();
        let descriptor = LiveDescriptorV3 {
            schema_version: 3,
            generation: live_generation,
            render: RenderCapability {
                url: format!("/{}", viewer("components/render")),
                token: render_token.clone(),
                instances: Some(true),
            },
        };
        assets.insert(viewer("live.json"), encode(&descriptor));
        let mut plans: Vec<_> = generation.plans().values().collect();
        plans.sort_by_key(|plan| (plan.entry, plan.viewport, plan.color_scheme));
        let routes: Vec<RenderRoute> = plans
            .into_iter()
            .map(|plan| RenderRoute {
                route: plan.route.clone(),
                path: generation.catalogue().model.entries[plan.entry]
                    .metadata
                    .path
                    .clone(),
                viewport: plan.viewport,
                color_scheme: plan.color_scheme,
            })
            .collect();
        let views = routes
            .iter()
            .filter(|route| route.viewport.is_some())
            .map(|route| (route.route.clone(), route.clone()))
            .collect();
        let shared = Arc::new(Generation {
            prop_validators: generation.catalogue().prop_validators.clone(),
            model: Arc::new(generation.catalogue().model.clone()),
            view_keys: keys,
            config_path: state.config_path,
            changes: None,
            routes,
            views,
            assets,
            documents: input.documents,
            entries: generation
                .catalogue()
                .model
                .entries
                .iter()
                .map(|entry| entry.metadata.path.clone())
                .collect(),
            stub: shell::html(&index.identity.title).into(),
            render_token,
        });
        Ok(Arc::new(Snapshot {
            changes: None,
            generation: shared,
            document_keys,
            details,
            recent_details,
            completed,
            lease: Arc::new(RevisionLease::default()),
            index,
            files,
        }))
    }
}

pub(crate) fn encode(value: &impl serde::Serialize) -> File {
    let text = canonical::to_string(value)
        .expect("The private Serve encoder receives only Mokly JSON shapes with string map keys");
    File {
        bytes: text.into_bytes().into(),
        content_type: "application/json; charset=utf-8".into(),
    }
}

#[tracing::instrument(name = "index.build", skip_all)]
pub(crate) fn encode_index(index: &CatalogueReadModel) -> File {
    encode(index)
}
