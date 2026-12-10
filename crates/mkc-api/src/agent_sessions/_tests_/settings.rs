//! The API settings and the title setup of the Postgres route fixture.

use std::path::Path;
use std::sync::Arc;

use mkc_branch_sandbox::provider::BranchSandboxProvider;
use mkc_config::branch_sandboxes::BranchSandboxSettings;
use mkc_config::connect::ConnectSettings;
use mkc_config::github::GitHubSettings;
use mkc_config::mokly_keys::{MoklyKey, read_mokly_key};
use mkc_config::publications::{FileStorage, PublicationSettings};
use mkc_config::secret_keys::SecretKey;
use mkc_config::settings::{EnvironmentMock, Mail, Settings};
use mkc_config::title_key::TitleKey;
use mkc_title_model::anthropic::TitleModelFactory;
use unimock::{MockFn, Unimock, matching};

use crate::branch_providers::BranchProviderFactory;
use crate::error::Result;

use super::support::ORIGIN;

/// The title key of a fixture, and the factory that builds its title model.
pub(crate) struct TitleSetup {
    pub(crate) key: TitleKey,
    pub(crate) models: Arc<dyn TitleModelFactory>,
}

impl TitleSetup {
    /// No title key, and a factory that fails the test when the API builds a model.
    pub(crate) fn off() -> Self {
        Self {
            key: TitleKey::Off,
            models: Arc::new(Unimock::new(())),
        }
    }
}

/// The branch sandbox provider of the fixture. Its provider fails a test on any call: the
/// fixture composes the API but never serves it, so no sandbox job runs.
pub(super) struct NoSandboxJobs;

impl BranchProviderFactory for NoSandboxJobs {
    fn create(&self, _: &BranchSandboxSettings) -> Result<Arc<dyn BranchSandboxProvider>> {
        Ok(Arc::new(Unimock::new(())))
    }
}

/// Branch sandbox settings of a deployment that offers agent sessions. No
/// provider work runs in these tests.
fn branch_sandboxes() -> BranchSandboxSettings {
    BranchSandboxSettings {
        api_key: "e2b-test-key".into(),
        template: "mokly-branch-test".into(),
        deployment_id: "mokly-branch-test".into(),
        per_process: 4,
    }
}

/// The settings of one scratch database, with the optional GitHub settings,
/// sealing keys, title key, and Mokly key, and the branch sandbox settings.
pub(super) fn settings(
    database_url: &str,
    files: &Path,
    github: Option<GitHubSettings>,
    secret_keys: Vec<SecretKey>,
    http_loopback: bool,
    title_key: TitleKey,
    mokly_key: MoklyKey,
) -> Settings {
    let address = "127.0.0.1:0".parse().unwrap();
    Settings {
        bind: address,
        connect: ConnectSettings::default(),
        database_url: database_url.into(),
        trusted_proxies: Default::default(),
        app_origin: ORIGIN.into(),
        api_origin: "https://api.mokly.example".into(),
        desktop_client: false,
        mail: Mail::Log,
        preview_sign_in: None,
        github,
        billing: None,
        builds: None,
        branch_sandboxes: Some(branch_sandboxes()),
        secret_keys,
        mokly_claude_key: mokly_key,
        http_loopback,
        title_key,
        publications: PublicationSettings {
            upload_memory_bytes: 536_870_912,
            upload_blob_gzip: false,
            ingest_workers: 1,
            domain: "catalogues.example.net".into(),
            scheme: "https".into(),
            port: None,
            bind: address,
            signing_key: "a".repeat(64),
            storage: FileStorage::Local(files.to_owned()),
            hot_cache_bytes: 0,
        },
    }
}

/// Default model admission for route fixtures that do not call the provider.
pub(super) fn fixture_mokly_key() -> MoklyKey {
    read_mokly_key(&Unimock::new(
        EnvironmentMock::get
            .some_call(matching!("MKC_ANTHROPIC_API_KEY"))
            .returns(Some("fixture-mokly-key".to_owned())),
    ))
}
