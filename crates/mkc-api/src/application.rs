//! Application entry points and dependency injection for the API.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use mkc_agent_sandboxes::worker::SandboxWorker;
use mkc_auth::runtime::{Runtime, SystemRuntime};
use mkc_billing::overage_verification::OverageVerificationWorker;
use mkc_billing::seats::worker::SeatReconciler;
use mkc_billing::worker::worker::BillingDeliveryWorker;
use mkc_config::settings::Settings;
use mkc_domain::client_origins::AdmittedOrigins;
use mkc_live::connection::ClientEventKind;
use mkc_live_interface::relay::LiveRelay;
use mkc_publications::build_reconciliation::BuildReconciler;
use mkc_publications::build_worker::service::BuildWorker;
use mkc_title_model::anthropic::{AnthropicFactory, TitleModelFactory};
use tokio::net::TcpListener;

use crate::agent_runners::RunnerWakes;
use crate::agent_turns::runtime::TurnWorkers;
use crate::billing_providers::{BillingProviderFactory, SystemBillingProviderFactory};
use crate::branch_providers::{BranchProviderFactory, SystemBranchProviderFactory};
use crate::build_providers::{BuildProviderFactory, SystemBuildProviderFactory};
use crate::check_runtime::CheckDelivery;
use crate::connect::link::LinkListener;
use crate::dispatch::Dispatcher;
use crate::error::Result;
use crate::github_providers::{GitHubProviderFactory, SystemGitHubProviderFactory};
use crate::github_token_source::GitHubTokenSource;
use crate::github_worker::worker::DeliveryWorker;
use crate::live::handler::LiveComposition;
use crate::live_clock::{LiveClock, TokioLiveClock};
use crate::model_gateway::composition::ModelGateway;
use crate::preview_seed::service::PreviewSeeder;
use crate::session_titles::composition::Titles;
use crate::upload::UploadHandler;
use crate::worker_intervals::WorkerIntervals;

/// Running API behavior, independent of concrete wiring.
pub trait Application: Send + Sync {
    /// Bind and serve until shutdown; reports its actual socket through tracing.
    fn serve(&self) -> Pin<Box<dyn Future<Output = Result<()>> + Send + '_>>;

    /// Serve a caller-bound listener with the same router and worker lifetimes.
    fn serve_on(
        &self,
        listener: TcpListener,
    ) -> Pin<Box<dyn Future<Output = Result<()>> + Send + '_>>;

    /// Serve a bound listener until the embedding caller requests shutdown.
    fn serve_on_until(
        &self,
        listener: TcpListener,
        shutdown: Pin<Box<dyn Future<Output = ()> + Send>>,
    ) -> Pin<Box<dyn Future<Output = Result<()>> + Send + '_>>;
}

/// Composition boundary creating a fully configured application.
pub trait ApplicationFactory {
    /// Validate dependency connectivity and run migrations before serving.
    fn create(&self, settings: Settings) -> Result<Arc<dyn Application>>;
}

/// Production composition root; development changes only explicit configuration.
pub struct SystemApplicationFactory;

/// Application composition with an explicit provider factory for embedded use.
pub struct ConfiguredApplicationFactory {
    /// GitHub behavior factory; production uses the system implementation.
    pub github: Arc<dyn GitHubProviderFactory>,
    /// Billing behavior factory; production uses the system Stripe implementation.
    pub billing: Arc<dyn BillingProviderFactory>,
    /// Clock, identifiers and credentials shared by application services.
    pub runtime: Arc<dyn Runtime>,
    /// Build provider factory; tests inject a runner without E2B access.
    pub builds: Arc<dyn BuildProviderFactory>,
    /// Branch sandbox provider factory; tests inject a provider without E2B access.
    pub branch_sandboxes: Arc<dyn BranchProviderFactory>,
    /// Override the Postgres relay when embedding the API.
    pub live_relay: Option<Arc<dyn LiveRelay + Send + Sync>>,
    /// Client event kinds accepted by the live hub.
    pub live_event_kinds: &'static [ClientEventKind],
    /// Monotonic clock for live socket deadlines.
    pub live_clock: Arc<dyn LiveClock>,
    /// Worker loop pauses; production uses the defaults.
    pub intervals: WorkerIntervals,
    /// Session title model factory; production uses Anthropic's Messages API.
    pub title_models: Arc<dyn TitleModelFactory>,
    /// A source of a fresh token of a member's kept GitHub grant that replaces
    /// the gateway's source for Open pull request; tests put a double here.
    /// Production leaves it `None` and takes the token from the gateway. Open
    /// pull request needs the GitHub settings and the gateway in both cases.
    pub github_tokens: Option<Arc<dyn GitHubTokenSource>>,
}

pub(crate) struct ApiApplication {
    pub(crate) preview_seed: Arc<dyn PreviewSeeder>,
    pub(crate) settings: Settings,
    pub(crate) origins: AdmittedOrigins,
    pub(crate) dispatcher: Arc<dyn Dispatcher>,
    pub(crate) check_worker: Option<Arc<dyn CheckDelivery>>,
    pub(crate) build_worker: Option<Arc<dyn BuildWorker>>,
    pub(crate) build_reconciler: Option<Arc<dyn BuildReconciler>>,
    pub(crate) sandbox_worker: Option<Arc<dyn SandboxWorker>>,
    pub(crate) github_worker: Option<Arc<dyn DeliveryWorker>>,
    pub(crate) billing_worker: Option<Arc<dyn BillingDeliveryWorker>>,
    pub(crate) overage_worker: Option<Arc<dyn BillingDeliveryWorker>>,
    pub(crate) overage_verifier: Option<Arc<dyn OverageVerificationWorker>>,
    pub(crate) seat_worker: Option<Arc<dyn SeatReconciler>>,
    pub(crate) link_listener: Arc<dyn LinkListener>,
    pub(crate) runner_wakes: Option<Arc<RunnerWakes>>,
    pub(crate) turn_workers: Option<Arc<dyn TurnWorkers>>,
    pub(crate) upload: Arc<dyn UploadHandler>,
    pub(crate) live: LiveComposition,
    pub(crate) model_gateway: Option<Arc<ModelGateway>>,
    pub(crate) intervals: WorkerIntervals,
    pub(crate) titles: Titles,
}

impl ApplicationFactory for SystemApplicationFactory {
    fn create(&self, settings: Settings) -> Result<Arc<dyn Application>> {
        ConfiguredApplicationFactory::default().create(settings)
    }
}

impl Default for ConfiguredApplicationFactory {
    fn default() -> Self {
        Self {
            github: Arc::new(SystemGitHubProviderFactory),
            billing: Arc::new(SystemBillingProviderFactory),
            runtime: Arc::new(SystemRuntime),
            builds: Arc::new(SystemBuildProviderFactory),
            branch_sandboxes: Arc::new(SystemBranchProviderFactory),
            live_relay: None,
            live_event_kinds: &[],
            live_clock: Arc::new(TokioLiveClock),
            intervals: WorkerIntervals::default(),
            title_models: Arc::new(AnthropicFactory),
            github_tokens: None,
        }
    }
}

impl ApplicationFactory for ConfiguredApplicationFactory {
    fn create(&self, settings: Settings) -> Result<Arc<dyn Application>> {
        Ok(Arc::new(self.compose(settings)?))
    }
}
