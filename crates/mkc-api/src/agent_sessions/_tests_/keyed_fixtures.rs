//! Fixture APIs with login keys, a Mokly key, or GitHub settings, or without the branch
//! sandbox settings.

use std::sync::Arc;

use mkc_config::github::GitHubSettings;
use mkc_config::mokly_keys::MoklyKey;
use mkc_config::secret_keys::SecretKey;

use crate::github_providers::GitHubProviderFactory;

use super::runtime::test_runtime;
use super::settings::TitleSetup;
use super::support::{Fixture, factory};

impl Fixture {
    /// An API of a deployment without the branch sandbox settings.
    pub(super) fn without_branch_sandboxes() -> Option<Self> {
        let runtime = Arc::new(test_runtime(false).no_verify_in_drop());
        Self::build(
            factory(runtime),
            None,
            Vec::new(),
            false,
            TitleSetup::off(),
            MoklyKey::Off,
            false,
        )
    }

    pub(crate) fn with_agent_logins(
        secret_keys: Vec<SecretKey>,
        http_loopback: bool,
    ) -> Option<Self> {
        let runtime = Arc::new(test_runtime(false).no_verify_in_drop());
        Self::build(
            factory(runtime),
            None,
            secret_keys,
            http_loopback,
            TitleSetup::off(),
            MoklyKey::Off,
            true,
        )
    }

    /// An API with the login keys `secret_keys` and `mokly_key` as its
    /// `MKC_ANTHROPIC_API_KEY` setting.
    pub(crate) fn with_mokly_key(secret_keys: Vec<SecretKey>, mokly_key: MoklyKey) -> Option<Self> {
        let runtime = Arc::new(test_runtime(false).no_verify_in_drop());
        Self::build(
            factory(runtime),
            None,
            secret_keys,
            false,
            TitleSetup::off(),
            mokly_key,
            true,
        )
    }

    /// The API with the keys of `secret_keys`, the GitHub settings `github`,
    /// and the GitHub providers that `providers` composes. Development HTTP
    /// endpoints on loopback hosts are allowed.
    pub(crate) fn with_github(
        providers: Arc<dyn GitHubProviderFactory>,
        github: GitHubSettings,
        secret_keys: Vec<SecretKey>,
    ) -> Option<Self> {
        let mut factory = factory(Arc::new(test_runtime(false).no_verify_in_drop()));
        factory.github = providers;
        Self::build(
            factory,
            Some(github),
            secret_keys,
            true,
            TitleSetup::off(),
            MoklyKey::Off,
            true,
        )
    }
}
