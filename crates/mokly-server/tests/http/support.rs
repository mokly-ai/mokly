//! Real native graph and local HTTP fixture for end-to-end delivery checks.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;

use std::time::Duration;
use unimock::Unimock;

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::{Builder, CatalogueBuilder, PreparedCatalogue};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::compiler::Compiler;
use mokly_css::resolver::SourceResolver;
use mokly_css::types::IdentityProcessor;
use mokly_graph::cache::MemoryCache;
use mokly_graph::cache_handle::RenderCacheHandle;
use mokly_graph::graph::Graph;
use mokly_graph::policy::FilePolicy;
use mokly_graph::source_snapshot::SourceSnapshot;
use mokly_graph::types::{RenderGeneration, RenderGraph};
use mokly_graph::workers::ThreadWorkers;
use mokly_html::composition::HtmlComposer;
use mokly_html::fragment::DeferredFragments;
use mokly_model::public_detail::EntryDetail;
use mokly_server::application::Application;
use mokly_server::asset_streams::TemporaryAssets;
use mokly_server::assets::File;
use mokly_server::backend::GraphDocuments;
use mokly_server::clock::MonotonicClock;
use mokly_server::host_origin::HostHeaders;
use mokly_server::preview::MemoryPreviews;
use mokly_server::public_read::ConfinedReader;
use mokly_server::publication::{Publications, SharedPublication};
use mokly_server::runtime::{ServerRuntime, TokioServer};
use mokly_server::shutdown::FixedLifecycle;
use mokly_server::snapshot::{Projector, Snapshot, SnapshotFactory, SnapshotInput};
use mokly_server::warnings::TracingWarnings;
use mokly_server::work::Workers;
use mokly_source_interface::tree::SourceTree;
use tempfile::TempDir;
use tokio::sync::watch;

#[path = "host_fixture.rs"]
pub(super) mod host_fixture;

use self::host_fixture::{copy, install_comparison};

pub struct Harness {
    pub root: TempDir,
    pub generation: Arc<dyn RenderGeneration>,
    graph: Arc<dyn RenderGraph>,
    config: ResolvedConfig,
    prepared: PreparedCatalogue,
    pub snapshot: Arc<Snapshot>,
    pub publications: Arc<SharedPublication>,
    pub public: Arc<ConfinedReader>,
    pub url: String,
    pub client: reqwest::Client,
    host_origin: Option<HostHeaders>,
    stop: watch::Sender<bool>,
    handle: tokio::task::JoinHandle<mokly_server::error::Result<()>>,
}

impl Harness {
    pub async fn new() -> Self {
        Self::with_lifecycle(Arc::new(FixedLifecycle)).await
    }
    pub async fn with_lifecycle(lifecycle: Arc<dyn mokly_server::shutdown::Lifecycle>) -> Self {
        Self::with_fixture(lifecycle, |_| {}, None).await
    }
    pub async fn with_edit(edit: fn(&Path)) -> Self {
        Self::with_fixture(Arc::new(FixedLifecycle), edit, None).await
    }
    pub(super) async fn with_fixture(
        lifecycle: Arc<dyn mokly_server::shutdown::Lifecycle>,
        edit: fn(&Path),
        host_origin: Option<HostHeaders>,
    ) -> Self {
        let root = TempDir::new().unwrap();
        copy(
            &Path::new(env!("CARGO_MANIFEST_DIR")).join("../mokly-graph/tests/fixtures/catalogue"),
            root.path(),
        );
        edit(root.path());
        let tree: Arc<dyn SourceTree> = Arc::new(WorkingTree);
        let config = Loader { tree: tree.clone() }
            .load(root.path(), None)
            .unwrap();
        let prepared = Builder {
            tree: tree.clone(),
            discovery: Arc::new(Discoverer { tree: tree.clone() }),
            definitions: Arc::new(Unimock::new(())),
        }
        .prepare(&config, None)
        .unwrap();
        let captured: Arc<dyn SourceTree> = Arc::new(SourceSnapshot::new(tree.clone()));
        let graph: Arc<dyn RenderGraph> = Arc::new(Graph {
            inputs: Default::default(),
            tree: captured.clone(),
            composer: Arc::new(HtmlComposer {
                fragments: Arc::new(DeferredFragments),
            }),
            stylesheets: Arc::new(Compiler {
                tree: captured.clone(),
                repo_root: config.repo_root.clone(),
                resolution: Default::default(),
                resolver: Arc::new(SourceResolver {
                    settings: Default::default(),
                    tree: captured,
                    repo_root: config.repo_root.clone(),
                }),
                processor: Arc::new(IdentityProcessor),
            }),
            cache: RenderCacheHandle::new(Arc::new(MemoryCache::new(16 * 1024 * 1024, 0))),
            workers: Arc::new(ThreadWorkers::new(2).unwrap()),
            version: "fixture".into(),
        });
        let generation = graph
            .prepare(config.clone(), prepared.clone(), None)
            .unwrap();
        let mut assets = BTreeMap::new();
        for (path, content_type) in [
            ("client/shell.js", "text/javascript; charset=utf-8"),
            ("client/frame-probe.js", "text/javascript; charset=utf-8"),
            ("shell.css", "text/css; charset=utf-8"),
            ("fonts/Geist-Variable.woff2", "font/woff2"),
            ("fonts/GeistMono-Variable.woff2", "font/woff2"),
            ("client/brand.svg", "image/svg+xml"),
        ] {
            assets.insert(
                format!("mokly-viewer/{path}"),
                File {
                    bytes: b"fixture".to_vec().into(),
                    content_type: content_type.into(),
                },
            );
        }
        let policy = FilePolicy::new(
            tree,
            &config,
            &generation.catalogue().model.sources,
            Default::default(),
            None,
        )
        .unwrap();
        let public = Arc::new(ConfinedReader {
            repo_root: config.repo_root.clone(),
            policy: Arc::new(policy),
        });
        let docs = Arc::new(
            GraphDocuments::new(
                generation.clone(),
                public.clone(),
                Arc::new(TracingWarnings),
                Arc::new(TemporaryAssets),
            )
            .with_host_origin(host_origin.clone()),
        );
        let projector: &dyn SnapshotFactory = &Projector {
            deployment_id: "a".repeat(64),
            render_token: "b".repeat(64),
        };
        let snapshot = projector
            .create(
                generation.clone(),
                SnapshotInput {
                    documents: docs,
                    revision: 1,
                    config_path: "mokly.config.json".into(),
                    base: None,
                    assets,
                },
            )
            .unwrap();
        let publications = Arc::new(SharedPublication::new(snapshot.clone()));
        let mut app = Application::new(
            publications.clone(),
            Arc::new(MemoryPreviews::new(
                Arc::new(MonotonicClock::default()),
                "test-secret".into(),
            )),
            Arc::new(Workers::new(
                2,
                Arc::new(mokly_server::diagnostics::TracingDiagnostics),
            )),
            Arc::new(mokly_server::diagnostics::TracingDiagnostics),
        );
        if host_origin.is_some() {
            app.comparisons = Some(install_comparison(&publications, &generation));
        }
        app.host_origin = host_origin.clone();
        let runtime: &dyn ServerRuntime = &TokioServer;
        let server = runtime.bind(0).await.unwrap();
        let url = format!("http://{}", server.address());
        let (stop, receiver) = watch::channel(false);
        let handle = tokio::spawn(server.run(Arc::new(app), receiver, lifecycle));
        Self {
            root,
            generation,
            graph,
            config,
            prepared,
            snapshot,
            publications,
            public,
            url,
            client: reqwest::Client::new(),
            host_origin,
            stop,
            handle,
        }
    }
    pub fn replacement(&self) -> Arc<Snapshot> {
        self.project_replacement(self.prepare_replacement())
    }
    pub fn prepare_replacement(&self) -> Arc<dyn RenderGeneration> {
        self.graph
            .prepare(self.config.clone(), self.prepared.clone(), None)
            .unwrap()
    }
    pub fn project_replacement(
        &self,
        replacement_generation: Arc<dyn RenderGeneration>,
    ) -> Arc<Snapshot> {
        let previous = self.publications.current();
        let documents = Arc::new(
            GraphDocuments::new(
                replacement_generation.clone(),
                self.public.clone(),
                Arc::new(TracingWarnings),
                Arc::new(TemporaryAssets),
            )
            .with_host_origin(self.host_origin.clone()),
        );
        let projector = Projector {
            deployment_id: "a".repeat(64),
            render_token: "b".repeat(64),
        };
        projector
            .replace(
                replacement_generation,
                SnapshotInput {
                    documents,
                    revision: previous.index.revision + 1,
                    config_path: "mokly.config.json".into(),
                    base: None,
                    assets: previous.generation.assets.clone(),
                },
                &previous,
            )
            .unwrap()
    }
    pub async fn close(self) {
        self.close_result().await.unwrap();
    }

    pub async fn wait_revision(&self, revision: u64) -> Arc<Snapshot> {
        tokio::time::timeout(Duration::from_secs(15), async {
            let mut updates = self.publications.subscribe().updates;
            loop {
                let current = self.publications.current();
                if current.index.revision >= revision {
                    return current;
                }
                updates.recv().await.unwrap();
            }
        })
        .await
        .unwrap()
    }

    pub async fn close_result(self) -> mokly_server::error::Result<()> {
        self.stop.send_replace(true);
        self.handle.await.unwrap()
    }
}

/// Read each detail with the publication revision.
pub(super) fn published_details(snapshot: &Snapshot) -> BTreeMap<String, EntryDetail> {
    snapshot
        .details
        .keys()
        .map(|path| (path.clone(), snapshot.detail(path).unwrap()))
        .collect()
}

pub fn headers(response: &reqwest::Response) {
    headers_with_cache(response, "no-store");
}

pub fn headers_with_cache(response: &reqwest::Response, expected: &str) {
    assert_eq!(response.headers()["cache-control"], expected);
    assert_eq!(response.headers()["x-content-type-options"], "nosniff");
    assert!(
        response
            .headers()
            .get("access-control-allow-origin")
            .is_none()
    );
}
