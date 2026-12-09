//! The API settings and the title setup of the Postgres route fixture.

use std::path::Path;
use std::sync::Arc;

use mkc_config::connect::ConnectSettings;
use mkc_config::github::GitHubSettings;
use mkc_config::mokly_keys::MoklyKey;
use mkc_config::publications::{FileStorage, PublicationSettings};
use mkc_config::secret_keys::SecretKey;
use mkc_config::settings::{Mail, Settings};
use mkc_config::title_key::TitleKey;
use mkc_title_model::anthropic::TitleModelFactory;
use unimock::Unimock;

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

/// The settings of one scratch database, with the optional GitHub settings,
/// sealing keys, title key, and Mokly key.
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
        branch_sandboxes: None,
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
