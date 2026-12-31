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
use mokly_cli::cancellation::Cancellation;
use mokly_cli::cancelled_work::CancellableTree;
use mokly_cli::grammar::Build;
use mokly_cli::output::Style;
use mokly_cli::pre_installation;
use mokly_cli::redaction::Redactor;
use mokly_cli::static_admission::{Admission, OutputAdmission};
use mokly_cli::static_build::{self, Phases, PublicationContext, Request, StaticBuild, Timestamp};
use mokly_graph::cache::RenderCache;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::upload::Publication;
use mokly_platform::rename::{Rename, SystemRename};
use mokly_sidecar::pool::SidecarPool;
use mokly_source_interface::tree::SourceTree;
use mokly_static::assembly::CatalogueAssembler;
use mokly_static::filesystem::{Files, SystemFiles};
use mokly_static::fingerprint::CapturedTree;
use mokly_static::modules::preview_calls_mock;
use mokly_static::transaction::{OutputTransactions, Transaction, Transactions};

use crate::static_services::{BuildServices, Running};
#[cfg(debug_assertions)]
use crate::test_faults;
use crate::{changes_runtime, static_setup, viewer_assets};
use mokly_cli::options;

#[derive(Clone)]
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
    let services = Arc::new(BuildServices::new(
        cwd,
        &options.common,
        context,
        tree.clone(),
    ));
    let admission: &dyn Admission = &OutputAdmission {
        config: Arc::new(Loader { tree }),
        storybook: services.clone(),
        transactions,
        cancellation: context.cancellation.clone(),
        runtime_roots,
    };
    let git_root = publication.as_ref().map(|input| input.repository.as_path());
    let admitted = match admission.open(cwd, options, git_root) {
        Ok(admitted) => admitted,
        Err(primary) => return Err(services.stop(primary)),
    };
    let mut config = admitted.config;
    options::apply_base_install_scripts(
        &mut config,
        options.common.base_install_scripts_override(),
    );
    let mut transaction = admitted.transaction;
    let publication = publication
        .zip(admitted.config_path)
        .map(|(input, config_path)| PublicationContext {
            identity: input.identity,
            config_path,
        });
    let result = prepare(
        cwd,
        options,
        services.as_ref(),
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
    build_services: &BuildServices,
    config: &ResolvedConfig,
    captured: Arc<CapturedTree>,
    publication: Option<PublicationContext>,
    transaction: &mut dyn Transaction,
) -> Result<Artifact, BuildError> {
    let context = &build_services.context;
    let tree: Arc<dyn SourceTree> = captured.clone();
    let setup = pre_installation::settle(
        static_setup::setup(options, config, build_services),
        context.cancellation.as_ref(),
    );
    let static_setup::Setup {
        running: Running { services, drain },
        viewer,
        pinned,
    } = match setup {
        Ok(value) => value,
        Err(primary) => return abandon(context, transaction, build_services.stop(primary)),
    };
    let render: Arc<dyn BuildService> = Arc::new(CatalogueBuild {
        inputs: Some(captured.clone()),
        changes: changes_runtime::service(
            &services,
            captured.clone(),
            context.cancellation.clone(),
            pinned,
            context.phases.clone(),
            options.common.base_install_scripts_override(),
        ),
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
        live_pool: Some(services.pool),
        phases: context.phases.clone(),
        timestamp: Arc::new(SystemTimestamp),
    };
    service.build(
        Request {
            cwd,
            config,
            options,
            viewer,
            publication,
        },
        transaction,
    )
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
    fn load(&self, _: &Path, _: Option<&Path>) -> mokly_catalogue::error::Result<ResolvedConfig> {
        Ok(self.0.clone())
    }
}
struct SystemTimestamp;
impl Timestamp for SystemTimestamp {
    fn now(&self) -> String {
        Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
    }
}
