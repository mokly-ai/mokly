//! Native composition root for the shared build and publish output pipeline.

use std::env;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use chrono::{SecondsFormat, Utc};

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::Builder;
use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::build::{BuildError, BuildService, CatalogueBuild};
use mokly_cli::build_base_reports::BaseReports;
use mokly_cli::cancellation::Cancellation;
use mokly_cli::cancelled_work::CancellableTree;
use mokly_cli::grammar::Build;
use mokly_cli::output::Style;
use mokly_cli::pre_installation;
use mokly_cli::redaction::Redactor;
use mokly_cli::static_admission::{Admission, OutputAdmission};
use mokly_cli::static_build::{self, Drain, Phases, Request, StaticBuild, Timestamp};
use mokly_graph::cache::RenderCache;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::upload::Publication;
use mokly_platform::rename::{Rename, SystemRename};
use mokly_render::runtime::Runtime;
use mokly_sidecar::pool::SidecarPool;
use mokly_source_interface::tree::SourceTree;
use mokly_static::assembly::CatalogueAssembler;
use mokly_static::filesystem::{Files, SystemFiles};
use mokly_static::fingerprint::CapturedTree;
use mokly_static::modules::preview_calls_mock;
use mokly_static::transaction::{OutputTransactions, Transaction, Transactions};

use crate::pool_drain::PoolDrain;
#[cfg(debug_assertions)]
use crate::test_faults;
use crate::{changes_runtime, static_setup, viewer_assets};
use mokly_cli::options;

pub(super) struct Context {
    pub(super) style: Style,
    pub(super) redactor: Arc<Redactor>,
    pub(super) cancellation: Arc<dyn Cancellation>,
    pub(super) pool: Arc<Mutex<Option<Arc<dyn SidecarPool>>>>,
    pub(super) phases: Arc<dyn Phases>,
    pub(super) cache: Arc<dyn RenderCache>,
}

pub(super) struct PublicationInput {
    pub(super) identity: Publication,
    pub(super) repository: PathBuf,
}

pub(super) fn run(
    cwd: &Path,
    options: &Build,
    context: &Context,
    publication: Option<PublicationInput>,
) -> Result<(Artifact, PathBuf), BuildError> {
    context.phases.start(static_build::Phase::Configuration);
    let source: Arc<dyn SourceTree> = Arc::new(WorkingTree);
    #[cfg(debug_assertions)]
    let source = test_faults::tree(source);
    let live: Arc<dyn SourceTree> = Arc::new(CancellableTree {
        inner: source,
        cancellation: context.cancellation.clone(),
    });
    let captured = Arc::new(CapturedTree::new(live));
    let tree: Arc<dyn SourceTree> = captured.clone();
    let files: Arc<dyn Files> = Arc::new(SystemFiles);
    let rename: Arc<dyn Rename> = Arc::new(SystemRename);
    #[cfg(debug_assertions)]
    let (files, rename) = (test_faults::files(files), test_faults::rename(rename));
    let transactions: Arc<dyn Transactions> = Arc::new(OutputTransactions { files, rename });
    #[cfg(debug_assertions)]
    let transactions = test_faults::transactions(transactions);
    let runtime_roots = env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(Path::to_owned))
        .into_iter()
        .chain(env::var_os("MOKLY_PACKAGE_ROOT").map(PathBuf::from))
        .chain(viewer_assets::dist())
        .collect();
    let admission: &dyn Admission = &OutputAdmission {
        config: Arc::new(Loader { tree: tree.clone() }),
        transactions,
        cancellation: context.cancellation.clone(),
        runtime_roots,
    };
    let admitted = admission.open(cwd, options, publication.is_some())?;
    let mut config = admitted.config;
    options::apply_base_install_scripts(
        &mut config,
        options.common.base_install_scripts_override(),
    );
    let mut transaction = admitted.transaction;
    let result = prepare(
        cwd,
        options,
        context,
        &config,
        captured,
        publication,
        transaction.as_mut(),
    );
    result.map(|artifact| (artifact, config.repo_root))
}

#[tracing::instrument(name = "output.write", skip_all, err)]
fn prepare(
    cwd: &Path,
    options: &Build,
    context: &Context,
    config: &ResolvedConfig,
    captured: Arc<CapturedTree>,
    publication: Option<PublicationInput>,
    transaction: &mut dyn Transaction,
) -> Result<Artifact, BuildError> {
    let tree: Arc<dyn SourceTree> = captured.clone();
    let reports = Arc::new(BaseReports::default());
    let setup = pre_installation::settle(
        static_setup::setup(cwd, options, context, config, tree.clone(), reports.clone()),
        context.cancellation.as_ref(),
    );
    let static_setup::Setup {
        services,
        viewer,
        pinned,
    } = match setup {
        Ok(value) => value,
        Err(primary) => return abandon(context, transaction, primary),
    };
    *context
        .pool
        .lock()
        .unwrap_or_else(|error| error.into_inner()) = Some(services.pool.clone());
    let drain: Arc<dyn Drain> = Arc::new(PoolDrain::new(services.pool.clone()));
    let config = match pre_installation::settle(
        expand(config.clone(), services.runtime.as_ref(), transaction),
        context.cancellation.as_ref(),
    ) {
        Ok(config) => config,
        Err(primary) => {
            let primary = match drain.stop() {
                Ok(()) => primary,
                Err(shutdown) => BuildError::Shutdown {
                    primary: Box::new(primary),
                    shutdown: Box::new(shutdown),
                },
            };
            return abandon(context, transaction, primary);
        }
    };
    let changes = changes_runtime::service(
        &services,
        captured.clone(),
        context.cancellation.clone(),
        pinned,
        context.phases.clone(),
        options.common.base_install_scripts_override(),
        reports,
    );
    let render: Arc<dyn BuildService> = Arc::new(CatalogueBuild {
        inputs: Some(captured.clone()),
        changes: changes.clone(),
        early: (!options.no_changes).then_some(changes),
        cancellation: context.cancellation.clone(),
        graphs: services.runtime.clone(),
        config: Arc::new(LoadedConfig(config.clone())),
        catalogue: Builder {
            tree: tree.clone(),
            discovery: Arc::new(Discoverer { tree: tree.clone() }),
            definitions: services.runtime,
        }
        .with_preview_mock_scan(preview_calls_mock),
    });
    #[cfg(debug_assertions)]
    let render = test_faults::render(render);
    let service: &dyn StaticBuild = &static_build::Builder {
        render,
        assembler: Arc::new(CatalogueAssembler {
            tree: captured.clone(),
        }),
        inputs: captured,
        cancellation: context.cancellation.clone(),
        drain: drain.clone(),
        phases: context.phases.clone(),
        timestamp: Arc::new(SystemTimestamp),
    };
    let repository = publication
        .as_ref()
        .map_or(&config.repo_root, |input| &input.repository);
    let metadata = publication.as_ref().map(|input| input.identity.clone());
    service
        .build(
            Request {
                cwd,
                config: &config,
                options,
                viewer,
                repository,
                publication: metadata,
            },
            transaction,
        )
        .map(|(artifact, _summary)| artifact)
}

fn expand(
    mut config: ResolvedConfig,
    runtime: &Runtime,
    transaction: &mut dyn Transaction,
) -> Result<ResolvedConfig, BuildError> {
    if config.needs_storybook() {
        runtime
            .expand_storybook_roots(&mut config)
            .map_err(|source| BuildError::Catalogue { source })?;
        let roots = config
            .roots
            .iter()
            .filter(|root| root.from_storybook_main())
            .flat_map(|root| [root.directory.clone(), root.identity.clone()])
            .collect();
        let protected = config
            .authored_inputs
            .iter()
            .cloned()
            .chain(
                config
                    .storybook_read_paths()
                    .map(|path| config.repo_root.join(path)),
            )
            .collect();
        transaction
            .protect_roots(roots, protected)
            .map_err(|source| BuildError::Static { source })?;
    }
    Ok(config)
}

fn abandon<T>(
    context: &Context,
    transaction: &mut dyn Transaction,
    primary: BuildError,
) -> Result<T, BuildError> {
    let _protection = context
        .cancellation
        .protect_output()
        .ok_or(BuildError::Cancelled)?;
    match transaction.abandon() {
        Ok(()) => Err(primary),
        Err(cleanup) => Err(BuildError::Cleanup {
            primary: Box::new(primary),
            cleanup: Box::new(cleanup),
            path: transaction.recovery_path().into(),
        }),
    }
}

struct LoadedConfig(ResolvedConfig);
impl ConfigLoader for LoadedConfig {
    fn load(&self, _: &Path, _: Option<&str>) -> mokly_catalogue::error::Result<ResolvedConfig> {
        Ok(self.0.clone())
    }
}
struct SystemTimestamp;
impl Timestamp for SystemTimestamp {
    fn now(&self) -> String {
        Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
    }
}
