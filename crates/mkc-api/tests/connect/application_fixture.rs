//! Full API application and settings shared by the connect integration tests.

use std::net::SocketAddr;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use chrono::{DateTime, TimeDelta, Utc};
use mkc_api::application::{ApplicationFactory, ConfiguredApplicationFactory};
use mkc_api::connect::service::ConnectApi;
use mkc_api::connect::views::LinkGrant;
use mkc_api::error;
use mkc_auth::runtime::RuntimeMock;
use mkc_config::connect::ConnectSettings;
use mkc_config::mokly_keys::{MoklyKey, read_mokly_key};
use mkc_config::publications::{FileStorage, PublicationSettings};
use mkc_config::secret_keys::{SecretKey, read_secret_keys};
use mkc_config::settings::{EnvironmentMock, Mail, Settings};
use mkc_config::title_key::TitleKey;
use mkc_test_pg::scratch_schema::ScratchSchema;
use reqwest::{Client, Method, RequestBuilder, Response, StatusCode, header};
use serde_json::Value;
use tempfile::TempDir;
use tokio::net::TcpListener;
use tokio_util::sync::CancellationToken;
use tokio_util::task::AbortOnDropHandle;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::fixture::{EXCHANGE_PATH, Harness, LINK_PATH, PEER, now};
use super::machine_fixture::{GUARD, guarded};
use super::record_fixture::body_of;

pub(super) const RUNNER_KEY: [u8; 32] = [7; 32];

/// Bound API server, with its client and shutdown signal.
pub(super) struct HttpApi {
    /// Public API origin on a test-specific loopback port.
    pub(super) origin: String,
    app_origin: String,
    client: Client,
    shutdown: CancellationToken,
    serving: AbortOnDropHandle<error::Result<()>>,
    _files: TempDir,
}

impl HttpApi {
    /// Start the configured application with a known clock and unique credentials.
    pub(super) async fn start(database: &Harness, capacity: usize) -> Self {
        Self::start_with_secret_keys(database, capacity, Vec::new()).await
    }

    /// Start the configured application with the given command keys.
    pub(super) async fn start_with_secret_keys(
        database: &Harness,
        capacity: usize,
        secret_keys: Vec<SecretKey>,
    ) -> Self {
        Self::start_configured(database, capacity, secret_keys, MoklyKey::Off, 100).await
    }

    /// Start the application with the runner and an optional fixture gateway key.
    pub(super) async fn start_with_turns(database: &Harness, id_base: u64, key: bool) -> Self {
        let keys = read_secret_keys(&Unimock::new(
            EnvironmentMock::get
                .some_call(matching!("MKC_SECRET_KEYS"))
                .returns(Some(format!(
                    "test-key:{}",
                    URL_SAFE_NO_PAD.encode(RUNNER_KEY)
                ))),
        ))
        .unwrap();
        let key = if key {
            read_mokly_key(&Unimock::new(
                EnvironmentMock::get
                    .some_call(matching!("MKC_ANTHROPIC_API_KEY"))
                    .returns(Some("test-gateway-key".into())),
            ))
        } else {
            MoklyKey::Off
        };
        Self::start_configured(database, 2, keys, key, id_base).await
    }

    async fn start_configured(
        database: &Harness,
        capacity: usize,
        secret_keys: Vec<SecretKey>,
        key: MoklyKey,
        id_base: u64,
    ) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let files = tempfile::tempdir().unwrap();
        let mut settings = settings(database.schema(), address, files.path());
        settings.connect.links_per_process = capacity;
        settings.secret_keys = secret_keys;
        settings.mokly_claude_key = key;
        let origin = settings.api_origin.clone();
        let app_origin = settings.app_origin.clone();

        let ids = AtomicU64::new(id_base);
        let secrets = AtomicU64::new(1);
        let runtime = Unimock::new((
            RuntimeMock::now
                .each_call(matching!())
                .returns(exchange_time()),
            RuntimeMock::id
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    Uuid::from_u128(u128::from(ids.fetch_add(1, Ordering::Relaxed)))
                })),
            RuntimeMock::secret
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    let sequence = secrets.fetch_add(1, Ordering::Relaxed);
                    Ok(format!("{sequence:064x}"))
                })),
        ))
        .no_verify_in_drop();
        let app = ConfiguredApplicationFactory {
            runtime: Arc::new(runtime),
            ..ConfiguredApplicationFactory::default()
        }
        .create(settings)
        .unwrap();

        let shutdown = CancellationToken::new();
        let signal = shutdown.clone().cancelled_owned();
        let serving = AbortOnDropHandle::new(tokio::spawn(async move {
            app.serve_on_until(listener, Box::pin(signal)).await
        }));
        let client = Client::builder().no_proxy().timeout(GUARD).build().unwrap();
        Self {
            origin,
            app_origin,
            client,
            shutdown,
            serving,
            _files: files,
        }
    }

    /// Exchange a request body through the public HTTP API.
    pub(super) async fn exchange(&self, body: &Value) -> Response {
        self.client
            .post(self.exchange_url())
            .json(body)
            .send()
            .await
            .unwrap()
    }

    /// Use the real service to prepare a link for tests of the upgrade route.
    pub(super) fn seed_grant(
        &self,
        database: &Harness,
        sandbox: Uuid,
        sequence: u128,
    ) -> LinkGrant {
        let issued = database.start(sandbox, sequence);
        let mut service = database.service(sequence, exchange_time());
        service.api_origin = self.origin.clone();
        service.app_origin = self.app_origin.clone();
        service
            .exchange(
                &serde_json::to_vec(&body_of(sandbox, &issued.code)).unwrap(),
                PEER,
            )
            .unwrap()
    }

    /// Build a valid upgrade request over which a test can inspect a refusal body.
    pub(super) fn upgrade(&self, method: Method, grant: &LinkGrant) -> RequestBuilder {
        self.client
            .request(method, format!("{}{LINK_PATH}", self.origin))
            .header(header::CONNECTION, "Upgrade")
            .header(header::UPGRADE, "websocket")
            .header(header::SEC_WEBSOCKET_VERSION, "13")
            .header(header::SEC_WEBSOCKET_KEY, "dGhlIHNhbXBsZSBub25jZQ==")
            .bearer_auth(&grant.link_token)
    }

    /// Return the public exchange URL used by clients and machine target validation.
    pub(super) fn exchange_url(&self) -> String {
        format!("{}{EXCHANGE_PATH}", self.origin)
    }

    /// Request graceful shutdown and wait for the API to finish.
    pub(super) async fn stop(self) {
        self.shutdown.cancel();
        guarded(self.serving).await.unwrap().unwrap();
    }
}

/// The application clock is one minute after the harness issues codes.
pub(super) fn exchange_time() -> DateTime<Utc> {
    now() + TimeDelta::minutes(1)
}

/// Check the status and public reason together so a refusal failure shows both.
pub(super) async fn assert_failure(response: Response, status: StatusCode, reason: &str) {
    let actual = response.status();
    let bytes = response.bytes().await.unwrap();
    let body = serde_json::from_slice::<Value>(&bytes).ok();
    let actual_reason = body
        .as_ref()
        .and_then(|body| body["error"]["reason"].as_str());
    assert_eq!(
        (actual, actual_reason),
        (status, Some(reason)),
        "{}",
        String::from_utf8_lossy(&bytes)
    );
}

/// Configure the API for a scratch schema, local files and a bound port.
pub(super) fn settings(schema: &ScratchSchema, bind: SocketAddr, files: &Path) -> Settings {
    Settings {
        trusted_proxies: Default::default(),
        database_url: schema.scoped_url().to_owned(),
        bind,
        connect: ConnectSettings::default(),
        app_origin: "http://localhost:8081".into(),
        desktop_client: false,
        api_origin: format!("http://{bind}"),
        mail: Mail::Log,
        github: None,
        builds: None,
        branch_sandboxes: None,
        billing: None,
        preview_sign_in: None,
        secret_keys: Vec::new(),
        mokly_claude_key: MoklyKey::Off,
        http_loopback: false,
        title_key: TitleKey::Off,
        publications: PublicationSettings {
            upload_memory_bytes: 536_870_912,
            upload_blob_gzip: false,
            ingest_workers: 8,
            domain: "catalogues.example.net".into(),
            scheme: "https".into(),
            port: None,
            bind,
            signing_key: "a".repeat(64),
            storage: FileStorage::Local(files.to_owned()),
            hot_cache_bytes: 0,
        },
    }
}
