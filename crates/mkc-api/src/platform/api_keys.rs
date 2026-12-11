//! Authorization and lifecycle of API keys for both owners.

use mkc_auth::api_keys::permits_scopes;
use mkc_auth::runtime::hash;
use mkc_auth::scopes::Scope;
use mkc_domain::ids::ProjectId;
use mkc_domain::validation;
use mkc_store_interface::api_key::{ApiKey, KeyOwner};
use mkc_store_interface::store::Queries;

use crate::action::{KeyAction, KeyTarget};
use crate::payload::{Payload, Reply};
use crate::views::api_keys::{ApiKeyCreated, KeyEnd};

use super::error::{Error, ErrorResultExt, Result};
use super::execution::Execution;

impl Execution<'_> {
    pub(super) fn api_keys(
        &self,
        queries: &mut dyn Queries,
        target: KeyTarget,
        action: &KeyAction,
    ) -> Result<Reply> {
        let owner = match target {
            KeyTarget::Personal => KeyOwner::Personal(self.actor()?),
            KeyTarget::Project(project) => {
                if matches!(action, KeyAction::List) {
                    self.authorize_project_key_listing(queries, project)?;
                } else {
                    self.project_admin(queries, project)?;
                }
                KeyOwner::Project(project)
            }
        };
        match action {
            KeyAction::List => {
                let keys = queries
                    .api_keys(owner)
                    .context("list API keys")?
                    .into_iter()
                    .map(Into::into)
                    .collect();
                Ok(Reply::ok(Payload::ApiKeys(
                    self.page.page(keys, |key| key.id.0),
                )))
            }
            KeyAction::Create(input) => self.create_api_key(queries, owner, input),
            KeyAction::Revoke(id) => {
                if !queries
                    .revoke_api_key(owner, *id, self.now)
                    .context("revoke API key")?
                {
                    return Err(Error::NotFound);
                }
                Ok(Reply::empty())
            }
        }
    }

    fn authorize_project_key_listing(
        &self,
        queries: &mut dyn Queries,
        id: ProjectId,
    ) -> Result<()> {
        self.project_admin(queries, id).map(|_| ())
    }

    fn create_api_key(
        &self,
        queries: &mut dyn Queries,
        owner: KeyOwner,
        input: &NewKey,
    ) -> Result<Reply> {
        let name = validation::name(&input.name).ok_or(Error::InvalidInput)?;
        let scopes = input.scopes.iter().copied().collect();
        if !permits_scopes(owner, scopes) {
            return Err(Error::InvalidInput);
        }
        let secret = self.key_secret.as_ref().ok_or(Error::InvalidInput)?;
        let prefix = secret.get(..12).ok_or(Error::InvalidInput)?.to_owned();
        let key = ApiKey {
            id: self.id.into(),
            owner,
            name,
            prefix,
            token_hash: hash(secret),
            scopes,
            project_ids: input.project_ids.clone(),
            expires_at: input.end.at(self.now),
            created_at: self.now,
            last_used_at: None,
            revoked_at: None,
        };
        queries.insert_api_key(&key).context("insert API key")?;
        Ok(Reply::created(Payload::ApiKey(ApiKeyCreated {
            key: key.into(),
            secret: secret.clone(),
        })))
    }
}

#[derive(Clone, Debug)]
pub(crate) struct NewKey {
    pub(crate) name: String,
    pub(crate) scopes: Vec<Scope>,
    pub(crate) end: KeyEnd,
    pub(crate) project_ids: Option<Vec<ProjectId>>,
}
