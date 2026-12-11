//! API key format, owner scope limits and credential activity policy.

use chrono::Duration;
use mkc_store_interface::api_key::KeyOwner;
use mkc_store_interface::store::Callback;

use crate::error::{Error, ErrorResultExt, Result};
use crate::identity::Identity;
use crate::runtime::hash;
use crate::scopes::{Scope, ScopeSet};
use crate::service::AuthService;

/// When the key should record activity.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeyUse {
    /// Apply the five-minute activity throttle.
    Request,
    /// Leave activity to the committed upload transaction.
    Upload,
}

/// Whether the owner may delegate all requested scopes.
pub fn permits_scopes(owner: KeyOwner, scopes: ScopeSet) -> bool {
    match owner {
        KeyOwner::Personal(_) => scopes.iter().all(Scope::allows_personal_key),
        KeyOwner::Project(_) => scopes.iter().all(Scope::allows_project_key),
    }
}

impl AuthService {
    pub(crate) fn resolve_api_key(&self, credential: &str, usage: KeyUse) -> Result<Identity> {
        let secret = credential
            .strip_prefix("mkc_")
            .ok_or(Error::Unauthenticated)?;
        if secret.len() != 64
            || !secret
                .bytes()
                .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
        {
            return Err(Error::Unauthenticated);
        }
        let digest = hash(credential);
        let now = self.runtime.now();
        let before = now - Duration::minutes(5);
        let mut resolved = None;
        self.transact(true, &mut |queries| {
            let key = queries
                .api_key_by_hash(&digest)
                .context("resolve API key")?
                .filter(|key| key.active_at(now))
                .ok_or(Error::Unauthenticated)?;
            let user = match key.owner {
                KeyOwner::Personal(user) => queries.user(user).context("read API key user")?,
                KeyOwner::Project(_) => None,
            };
            let touch =
                usage == KeyUse::Request && key.last_used_at.is_none_or(|last| last < before);
            let id = key.id;
            let identity = Identity::for_key(key, user).ok_or(Error::Unauthenticated)?;
            resolved = Some((identity, touch, id));
            Ok(())
        })?;
        let (identity, touch, id) = resolved.ok_or(Error::Unauthenticated)?;
        if touch {
            self.store
                .autocommit(&mut Callback(&mut |queries| {
                    queries.touch_api_key(id, now, before)
                }))
                .context("record API key activity")?;
        }
        Ok(identity)
    }
}
