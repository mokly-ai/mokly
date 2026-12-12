//! The one E2B key that builds and branch sandboxes share, through the whole settings load.

use std::collections::HashMap;
use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::settings::{ConfigProvider, EnvironmentConfig, EnvironmentMock, Error};

const KEY: (&str, &str) = ("MKC_E2B_API_KEY", "secret-api-key");
const BUILDS: [(&str, &str); 2] = [
    ("MKC_E2B_BUILD_TEMPLATE", "template-v1"),
    ("MKC_E2B_DEPLOYMENT_ID", "main-preview"),
];
const BRANCHES: [(&str, &str); 2] = [
    (
        "MKC_E2B_BRANCH_TEMPLATE",
        "branchtemplate:00000000-0000-4000-8000-000000000001",
    ),
    ("MKC_E2B_BRANCH_DEPLOYMENT_ID", "main-preview-branches"),
];

/// A preview deployment with the GitHub App group and these E2B values.
fn config(e2b: &[(&'static str, &'static str)]) -> EnvironmentConfig {
    let mut values: HashMap<&str, String> = [
        ("MKC_ENV", "preview"),
        ("MKC_DATABASE_URL", "postgres://localhost/test"),
        ("MKC_APP_ORIGIN", "https://app.example.com"),
        ("MKC_API_ORIGIN", "https://api.example.com"),
        ("MKC_MAILER", "log"),
        ("MKC_CATALOGUE_ORIGIN", "https://catalogues.example.net"),
        ("MKC_FILE_STORE", "gcs"),
        ("MKC_GCS_BUCKET", "test-bucket"),
        ("MKC_GITHUB_APP_ID", "123"),
        ("MKC_GITHUB_CLIENT_ID", "Iv1.fixture"),
        ("MKC_GITHUB_CLIENT_SECRET", "client-secret"),
        ("MKC_GITHUB_APP_SLUG", "mokly-test"),
        ("MKC_GITHUB_PRIVATE_KEY", "private-key"),
    ]
    .into_iter()
    .chain(e2b.iter().copied())
    .map(|(key, value)| (key, value.to_owned()))
    .collect();
    values.insert("MKC_CATALOGUE_SIGNING_KEY", "a".repeat(64));
    values.insert("MKC_GITHUB_WEBHOOK_SECRET", "w".repeat(32));
    EnvironmentConfig {
        environment: Arc::new(Unimock::new(
            EnvironmentMock::get
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, key| values.get(key).cloned())),
        )),
    }
}

/// The key that each group loaded, builds first, or the key that the load refused.
fn loaded_keys(
    e2b: &[(&'static str, &'static str)],
) -> Result<(Option<String>, Option<String>), Option<&'static str>> {
    match config(e2b).load() {
        Ok(settings) => Ok((
            settings.builds.map(|group| group.api_key),
            settings.branch_sandboxes.map(|group| group.api_key),
        )),
        Err(Error::Invalid(key)) => Err(Some(key)),
        Err(_) => Err(None),
    }
}

#[test]
fn each_group_turns_on_by_its_own_settings_and_a_key_without_a_group_fails() {
    let shared = Some(KEY.1.to_owned());
    for (setup, e2b, expected) in [
        (
            "builds only",
            vec![KEY, BUILDS[0], BUILDS[1]],
            Ok((shared.clone(), None)),
        ),
        (
            "branch sandboxes only",
            vec![KEY, BRANCHES[0], BRANCHES[1]],
            Ok((None, shared.clone())),
        ),
        (
            "both groups",
            vec![KEY, BUILDS[0], BUILDS[1], BRANCHES[0], BRANCHES[1]],
            Ok((shared.clone(), shared.clone())),
        ),
        (
            "the key alone",
            vec![KEY],
            Err(Some("MKC_E2B_BUILD_TEMPLATE")),
        ),
        (
            "an empty key alone",
            vec![("MKC_E2B_API_KEY", "")],
            Err(Some("MKC_E2B_API_KEY")),
        ),
    ] {
        assert_eq!(loaded_keys(&e2b), expected, "{setup}");
    }
}
