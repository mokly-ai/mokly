//! Refuse malformed and expired key secrets before resolving a user.

use std::sync::Arc;

use mkc_domain::ids::ProjectId;
use mkc_store_interface::api_key::{ApiKey, ApiKeysMock, KeyOwner};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::api_keys::KeyUse;
use crate::error::Error;
use crate::runtime::hash;
use crate::scopes::Scope;
use crate::service::Authenticator;

use super::support::{clock, now, pure, read_service};

#[test]
fn malformed_api_keys_never_reach_the_store() {
    let auth = pure();
    for bearer in ["", "mkc_a", &format!("mkc_{}", "A".repeat(64))] {
        assert!(matches!(
            auth.authenticate_key(bearer, KeyUse::Upload),
            Err(Error::Unauthenticated)
        ));
    }
}

#[test]
fn a_key_refuses_use_at_its_exclusive_deadline() {
    let secret = format!("mkc_{}", "1".repeat(64));
    let key = ApiKey {
        id: Uuid::from_u128(10).into(),
        owner: KeyOwner::Project(ProjectId(Uuid::from_u128(11))),
        name: "CI".into(),
        prefix: "mkc_11111111".into(),
        token_hash: hash(&secret),
        scopes: [Scope::Publish].into_iter().collect(),
        project_ids: None,
        expires_at: Some(now()),
        created_at: now() - chrono::Duration::days(30),
        last_used_at: None,
        revoked_at: None,
    };
    let query = Unimock::new(
        ApiKeysMock::api_key_by_hash
            .next_call(matching!(_))
            .returns(Ok(Some(key))),
    );
    let auth = read_service(query, Arc::new(Unimock::new(())), clock());
    assert!(matches!(
        auth.authenticate_key(&secret, KeyUse::Request),
        Err(Error::Unauthenticated)
    ));
}
