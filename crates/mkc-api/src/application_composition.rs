//! Connect application services to their configured adapters.

use std::mem;
use std::sync::{Arc, Mutex};

use mkc_auth::service::{AuthService, Authenticator, PreviewSignIn};
use mkc_config::mokly_keys::MoklyKey;
use mkc_config::secret_keys::SecretKey;
use mkc_config::settings::{Mail, Settings};
use mkc_config::title_key::TitleKey;
use mkc_db::migration::{
    DieselMigrations, MigrationRunner, MigrationStatusFactory, PooledMigrationStatusFactory,
};
use mkc_domain::client_origins::AdmittedOrigins;
use mkc_email_interface::mail::Mailer;
use mkc_email_postmark::delivery::{LogMailer, PostmarkMailer};
use mkc_email_postmark::transport::{PostmarkHttpFactory, TransportFactory};
use mkc_publications::build_head::DatabaseBuildHeadRecorder;
use mkc_publications::build_scheduler::DatabaseBuildScheduler;
use mkc_session_host::replica_client::HyperReplicaScreenClient;
use mkc_store_pg::connection::{PgStoreFactory, PgStores, StoreFactory};
use mkc_store_pg::runtime;
use mokly_link::host::LinkHost;

use crate::agent_logins;
use crate::agent_runners::composition::from_key_ring;
use crate::agent_sessions;
use crate::agent_sessions::file_diff::service::AgentFileDiffService;
use crate::agent_sessions::pull_request::service::{AgentPullRequestService, AgentPullRequests};
use crate::application::{ApiApplication, ConfiguredApplicationFactory};
use crate::billing_services::BillingServices;
use crate::builds::service::{BuildsApi, BuildsService};
use crate::connect::link::{ConnectLinkListener, LinkListenerOptions};
use crate::connect::service::ConnectService;
use crate::dispatch::ApiDispatcher;
use crate::error::{ApiErrorResultExt, Result};
use crate::github_composition::{GitHubComposer, GitHubComposition};
use crate::health::{DatabaseHealth, HealthCheck, SystemHealthClock};
use crate::live::access::DatabaseSocketAccess;
use crate::live::handler::LiveComposition;
use crate::model_gateway;
use crate::model_gateway::composition::MoklyCredits;
use crate::platform::initial_plan::PreviewWorkspacePlan;
use crate::platform::service::{Platform, PlatformService};
use crate::preview_seed::factory::{SeedComposer, SystemSeedComposer};
use crate::publishing::{PublishingFactory, SystemPublishingFactory};
use crate::sandbox_runtime::{self, SandboxComposition};
use crate::secret_sealing::KeyRing;
use crate::session_titles;

impl ConfiguredApplicationFactory {
    pub(crate) fn compose(&self, mut settings: Settings) -> Result<ApiApplication> {
        let migrations: Arc<dyn MigrationRunner> = Arc::new(DieselMigrations);
        migrations
            .migrate(&settings.database_url)
            .context("migrate platform database")?;
        let factory: &dyn StoreFactory = &PgStoreFactory {
            runtime: Arc::new(runtime::SystemRuntime),
        };
        let PgStores { store, runners } = factory.connect_stores(&settings.database_url)?;
        let runtime = self.runtime.clone();
        let key_parts = mem::take(&mut settings.secret_keys)
            .into_iter()
            .map(SecretKey::into_parts)
            .collect::<Vec<_>>();
        let key_ring = KeyRing::new(key_parts.iter().cloned())
            .context("initialize stored secret keys")?
            .map(Arc::new);
        let runner = key_ring
            .as_ref()
            .map(|keys| from_key_ring(store.clone(), runners, keys.clone(), runtime.clone()));
        let mailer: Arc<dyn Mailer> = match &settings.mail {
            Mail::Log => Arc::new(LogMailer),
            Mail::Postmark {
                from,
                token,
                site_origin,
            } => Arc::new(PostmarkMailer {
                from: from.clone(),
                site_origin: site_origin.clone(),
                transport: PostmarkHttpFactory
                    .build(
                        "https://api.postmarkapp.com/email/withTemplate".to_owned(),
                        token.clone(),
                    )
                    .context("initialize Postmark transport")?,
            }),
        };
        let origins = AdmittedOrigins::new(settings.app_origin.clone(), settings.desktop_client);
        let auth: Arc<dyn Authenticator> = Arc::new(AuthService {
            store: store.clone(),
            runtime: runtime.clone(),
            mailer: mailer.clone(),
            origins: origins.clone(),
            preview_sign_in: settings
                .preview_sign_in
                .as_ref()
                .map(|config| PreviewSignIn::new(config.email.clone(), config.verifier.clone())),
        });
        let publishing = SystemPublishingFactory.create(
            &settings.publications,
            &settings.app_origin,
            &settings.api_origin,
            store.clone(),
            runtime.clone(),
        )?;
        let billing = BillingServices::create(
            self.billing.as_ref(),
            &settings,
            store.clone(),
            runtime.clone(),
        )?;
        let readiness: &dyn MigrationStatusFactory = &PooledMigrationStatusFactory;
        let health: Arc<dyn HealthCheck> = Arc::new(DatabaseHealth {
            migrations: readiness
                .connect(&settings.database_url)
                .context("connect readiness")?,
            clock: Arc::new(SystemHealthClock),
            cache: Mutex::new(None),
        });
        health.check()?;
        let composer: &dyn GitHubComposer = &GitHubComposition {
            factory: self.github.clone(),
            builds: self.builds.clone(),
            store: store.clone(),
            runtime: runtime.clone(),
            keys: key_ring.clone(),
        };
        let integration = composer.create(&settings, &publishing)?;
        let builds: Arc<dyn BuildsApi> = integration.build_api.unwrap_or_else(|| {
            Arc::new(BuildsService {
                head_recorder: Arc::new(DatabaseBuildHeadRecorder),
                store: store.clone(),
                runtime: runtime.clone(),
                scheduler: Arc::new(DatabaseBuildScheduler { configured: false }),
                repositories: None,
                pull_requests: None,
                locations: publishing.locations.clone(),
                configured: false,
            })
        });
        let platform: Arc<dyn Platform> = Arc::new(PlatformService {
            builds: builds.clone(),
            store: store.clone(),
            runtime: runtime.clone(),
            mailer,
            entitlements: billing.entitlements.clone(),
            billing: billing.lifecycle,
            preview_workspace: settings.preview_sign_in.as_ref().map(|config| {
                PreviewWorkspacePlan {
                    email: config.email.clone(),
                    plan: config.plan,
                }
            }),
            app_origin: settings.app_origin.clone(),
        });

        let agent_logins = agent_logins::service::compose(
            key_ring.clone(),
            store.clone(),
            runtime.clone(),
            settings.http_loopback,
        );
        let mokly_key = mem::replace(&mut settings.mokly_claude_key, MoklyKey::Off);
        let model_gateway = match key_ring {
            Some(key_ring) => Some(Arc::new(model_gateway::composition::compose(
                &key_parts,
                key_ring,
                store.clone(),
                runtime.clone(),
                &settings.api_origin,
                settings.github.as_ref(),
                integration.user_tokens,
                MoklyCredits {
                    key: mokly_key,
                    entitlements: billing.entitlements.clone(),
                },
            )?)),
            None => None,
        };
        let titles = session_titles::composition::compose(
            &mem::replace(&mut settings.title_key, TitleKey::Off),
            self.title_models.as_ref(),
            store.clone(),
            runtime.clone(),
        );
        let pull_requests: Option<Arc<dyn AgentPullRequests>> =
            match (integration.user_pull_requests, &model_gateway) {
                (Some(github), Some(model_gateway)) => Some(Arc::new(AgentPullRequestService {
                    store: store.clone(),
                    runtime: runtime.clone(),
                    tokens: self
                        .github_tokens
                        .clone()
                        .unwrap_or_else(|| model_gateway.github_tokens.clone()),
                    github,
                })),
                _ => None,
            };
        let link_listener = Arc::new(ConnectLinkListener::from_store(
            store.clone(),
            runtime.clone(),
            runtime.id(),
            Arc::new(LinkHost),
            Arc::new(HyperReplicaScreenClient::default()),
            LinkListenerOptions {
                timings: Default::default(),
                links_per_process: settings.connect.links_per_process,
            },
            runner.as_ref().map(|parts| parts.handler.clone()),
        ));
        let preview_seed = SystemSeedComposer.compose(
            auth.clone(),
            platform.clone(),
            &publishing,
            runtime.clone(),
        );
        let connect = Arc::new(ConnectService {
            store: store.clone(),
            runtime: runtime.clone(),
            app_origin: settings.app_origin.clone(),
            api_origin: settings.api_origin.clone(),
        });
        let sessions = agent_sessions::composition::compose(
            store.clone(),
            runtime.clone(),
            billing.entitlements.clone(),
            publishing.locations.clone(),
            titles.wake.clone(),
            runner.as_ref(),
            model_gateway.as_deref(),
        );
        let sandbox_worker = sandbox_runtime::compose(SandboxComposition {
            settings: settings.branch_sandboxes.as_ref(),
            providers: self.branch_sandboxes.as_ref(),
            tokens: integration.tokens,
            store: store.clone(),
            runtime: runtime.clone(),
            codes: connect.clone(),
            entitlements: billing.entitlements.clone(),
            turns: sessions.sandbox_turns,
            api_origin: &settings.api_origin,
        })?;
        let branch_sandboxes = settings.branch_sandboxes.is_some() && model_gateway.is_some();
        Ok(ApiApplication {
            preview_seed,
            settings,
            origins,
            dispatcher: Arc::new(ApiDispatcher {
                builds,
                agent_logins,
                agent_sessions: sessions.api,
                file_diffs: Arc::new(AgentFileDiffService {
                    store: store.clone(),
                    links: link_listener.clone(),
                }),
                branch_sandboxes,
                pull_requests,
                auth: auth.clone(),
                platform,
                health,
                github: integration.service,
                billing: billing.service,
                access: publishing.access,
                viewer: publishing.viewer,
                preview_hash_slots: Default::default(),
                connect,
            }),
            github_worker: integration.worker,
            check_worker: integration.checks,
            build_worker: integration.build_worker,
            build_reconciler: integration.reconciler,
            sandbox_worker,
            billing_worker: billing.delivery_worker,
            overage_worker: billing.overage_worker,
            overage_verifier: billing.overage_verifier,
            seat_worker: billing.seat_worker,
            link_listener,
            runner_wakes: runner.map(|parts| parts.wakes),
            turn_workers: sessions.workers,
            upload: publishing.upload,
            intervals: self.intervals,
            live: LiveComposition {
                access: Arc::new(DatabaseSocketAccess {
                    auth,
                    store,
                    runtime,
                }),
                clock: self.live_clock.clone(),
                relay: self.live_relay.clone(),
                event_kinds: self.live_event_kinds,
            },
            model_gateway,
            titles,
        })
    }
}
