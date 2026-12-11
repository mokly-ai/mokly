//! Billing harness identities and complete application settings.

use std::env;
use std::net::SocketAddr;

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use chrono::{DateTime, Utc};
use mkc_auth::session_policy;
use mkc_config::billing::{BillingSettings, DEFAULT_FINALIZATION_GRACE_SECONDS};
use mkc_config::branch_sandboxes::BranchSandboxSettings;
use mkc_config::mokly_keys::MoklyKey;
use mkc_config::publications::{FileStorage, PublicationSettings};
use mkc_config::secret_keys::read_secret_keys;
use mkc_config::settings::{EnvironmentMock, Mail, Settings};
use mkc_config::title_key::TitleKey;
use mkc_domain::ids::UserId;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use mkc_store_interface::user::User;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::harness::APP;
use super::stripe_double::{SECRET_KEY, WEBHOOK_SECRET};

#[derive(Clone)]
pub(super) struct Principal {
    pub(super) user: UserId,
    pub(super) email: String,
    pub(super) credential: String,
    pub(super) csrf: String,
}

pub(super) fn principal(email: &str) -> Principal {
    Principal {
        user: Uuid::now_v7().into(),
        email: email.into(),
        credential: format!("credential-{}", Uuid::now_v7()),
        csrf: format!("csrf-{}", Uuid::now_v7()),
    }
}

pub(super) fn seed_principal(
    queries: &mut dyn Queries,
    principal: &Principal,
    name: &str,
    now: DateTime<Utc>,
) -> Result<()> {
    queries.insert_user(&User {
        id: principal.user,
        email: principal.email.clone(),
        name: name.into(),
        created_at: now,
    })?;
    queries.insert_session(&session_policy::new_session(
        principal.user,
        &principal.credential,
        &principal.csrf,
        now,
    ))
}

/// Complete API settings whose metered overage writes follow `overage_writes`.
pub(super) fn settings(
    database_url: String,
    bind: SocketAddr,
    stripe: &str,
    overage_writes: bool,
) -> Settings {
    let secret_keys = read_secret_keys(&Unimock::new(
        EnvironmentMock::get
            .some_call(matching!("MKC_SECRET_KEYS"))
            .returns(Some(format!(
                "billing-test:{}",
                URL_SAFE_NO_PAD.encode([18; 32])
            ))),
    ))
    .unwrap();
    Settings {
        connect: Default::default(),
        trusted_proxies: Default::default(),
        database_url,
        bind,
        app_origin: APP.into(),
        desktop_client: false,
        api_origin: "http://127.0.0.1:8080".into(),
        mail: Mail::Log,
        github: None,
        builds: None,
        branch_sandboxes: Some(BranchSandboxSettings {
            api_key: "e2b-test-key".into(),
            template: "mokly-branch-test".into(),
            deployment_id: "mokly-branch-test".into(),
            per_process: 4,
        }),
        preview_sign_in: None,
        billing: Some(BillingSettings {
            secret_key: SECRET_KEY.into(),
            webhook_secret: WEBHOOK_SECRET.into(),
            api_origin: stripe.into(),
            finalization_grace_seconds: DEFAULT_FINALIZATION_GRACE_SECONDS,
            overage_writes,
        }),
        secret_keys,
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
            bind: "127.0.0.1:0".parse().unwrap(),
            signing_key: "a".repeat(64),
            storage: FileStorage::Local(
                env::temp_dir().join(format!("mkc-billing-{}", Uuid::now_v7())),
            ),
            hot_cache_bytes: 0,
        },
    }
}
