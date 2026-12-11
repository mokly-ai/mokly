//! Postgres retention uses the earliest login end and removes its dependent digests.

#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_store_interface::auth_prune::PruneBatch;
use mkc_store_interface::oauth::{OAuthCode, OAuthLogin, OAuthTokenKind, OAuthTokenPair};
use mkc_store_interface::scopes::Scope;
use mkc_store_interface::store::Callback;
use mkc_store_interface::user::User;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

#[test]
fn oauth_retention_removes_expired_codes_and_revoked_idle_or_ended_logins() {
    let schema = ScratchSchema::create("oauth_retention").expect("OAuth tests require Postgres");
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(schema.scoped_url())
    .unwrap();
    let cutoff: DateTime<Utc> = "2028-02-29T12:00:00Z".parse().unwrap();
    let past = cutoff - TimeDelta::days(60);
    let future = cutoff + TimeDelta::days(1);
    let user = User {
        id: Uuid::from_u128(7).into(),
        email: "owner@example.com".into(),
        name: "Owner".into(),
        created_at: past,
    };
    let batch = PruneBatch {
        limit: 2,
        timeout: Duration::from_secs(5),
    };
    store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_user(&user)?;
            for (index, expires_at, idle, revoked, code_expires) in [
                (1, cutoff, None, None, cutoff),
                (2, future, Some(cutoff), None, cutoff),
                (3, future, Some(future), Some(cutoff), cutoff),
                (4, future, Some(future), None, cutoff),
                (5, future, None, None, future),
            ] {
                let login_id = Uuid::from_u128(index);
                queries.insert_oauth_login(&OAuthLogin {
                    id: login_id,
                    user_id: user.id,
                    client_id: "mokly-cli".into(),
                    scopes: [Scope::Publish].into_iter().collect(),
                    device_label: None,
                    created_at: past,
                    last_used_at: idle.map(|_| past),
                    refresh_expires_at: idle,
                    expires_at,
                    revoked_at: revoked,
                })?;
                queries.insert_oauth_code(&OAuthCode {
                    login_id,
                    code_hash: format!("code-{index}"),
                    redirect_uri: "http://127.0.0.1:41101/callback".into(),
                    challenge: "challenge".into(),
                    expires_at: code_expires,
                    used_at: (index == 1).then_some(past),
                })?;
                queries.insert_oauth_token_pair(&OAuthTokenPair {
                    login_id,
                    access_hash: format!("access-{index}"),
                    refresh_hash: format!("refresh-{index}"),
                    access_expires_at: future,
                    refreshed_at: None,
                })?;
            }
            Ok(())
        }))
        .unwrap();
    store
        .transaction(&mut Callback(&mut |queries| {
            assert_eq!(queries.prune_oauth_codes(cutoff, batch)?, 2);
            assert_eq!(queries.prune_oauth_codes(cutoff, batch)?, 2);
            assert_eq!(queries.prune_oauth_codes(cutoff, batch)?, 0);
            assert_eq!(queries.prune_oauth_logins(cutoff, batch)?, 2);
            assert_eq!(queries.prune_oauth_logins(cutoff, batch)?, 1);
            assert_eq!(queries.prune_oauth_logins(cutoff, batch)?, 0);
            assert_eq!(
                queries
                    .oauth_logins(user.id, cutoff)?
                    .into_iter()
                    .map(|login| login.id)
                    .collect::<Vec<_>>(),
                [Uuid::from_u128(4), Uuid::from_u128(5)]
            );
            for (index, survives) in [(1, false), (2, false), (3, false), (4, true), (5, true)] {
                let pair =
                    queries.oauth_token_pair(OAuthTokenKind::Access, &format!("access-{index}"))?;
                assert_eq!(
                    pair.map(|pair| pair.login_id),
                    survives.then_some(Uuid::from_u128(index))
                );
                let code = queries.oauth_code(&format!("code-{index}"))?;
                assert_eq!(
                    code.map(|code| code.login_id),
                    (index == 5).then_some(Uuid::from_u128(index))
                );
            }
            Ok(())
        }))
        .unwrap();
}
