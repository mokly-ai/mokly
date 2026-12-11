//! Diesel queries and row mapping for API keys.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::api_keys::api_keys;
use mkc_domain::ids::TokenId;
use mkc_store_interface::api_key::{ApiKey, ApiKeys, KeyOwner};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use mkc_store_interface::scopes::{Scope, ScopeSet};
use uuid::Uuid;

use crate::queries::PgQueries;

#[derive(Queryable, Selectable, Insertable)]
#[diesel(table_name = api_keys)]
struct Row {
    id: Uuid,
    user_id: Option<Uuid>,
    project_id: Option<Uuid>,
    name: String,
    prefix: String,
    token_hash: String,
    scopes: Vec<Option<String>>,
    project_ids: Option<Vec<Option<Uuid>>>,
    expires_at: Option<DateTime<Utc>>,
    created_at: DateTime<Utc>,
    last_used_at: Option<DateTime<Utc>>,
    revoked_at: Option<DateTime<Utc>>,
}

impl Row {
    fn dto(self) -> Result<ApiKey> {
        let owner = match (self.user_id, self.project_id) {
            (Some(user), None) => KeyOwner::Personal(user.into()),
            (None, Some(project)) => KeyOwner::Project(project.into()),
            _ => return Err(Error::internal_message("invalid API key owner")),
        };
        let scopes = self.scopes.into_iter().map(|scope| {
            scope
                .ok_or_else(|| Error::internal_message("null API key scope"))?
                .parse::<Scope>()
                .context("decode API key scope")
        });
        Ok(ApiKey {
            id: self.id.into(),
            owner,
            name: self.name,
            prefix: self.prefix,
            token_hash: self.token_hash,
            scopes: scopes.collect::<Result<ScopeSet>>()?,
            project_ids: self
                .project_ids
                .map(|ids| ids.into_iter().flatten().map(Into::into).collect()),
            expires_at: self.expires_at,
            created_at: self.created_at,
            last_used_at: self.last_used_at,
            revoked_at: self.revoked_at,
        })
    }

    fn record(key: &ApiKey) -> Self {
        let (user_id, project_id) = owner_ids(key.owner);
        Self {
            id: key.id.0,
            user_id,
            project_id,
            name: key.name.clone(),
            prefix: key.prefix.clone(),
            token_hash: key.token_hash.clone(),
            scopes: key
                .scopes
                .iter()
                .map(|scope| Some(scope.as_str().to_owned()))
                .collect(),
            project_ids: key
                .project_ids
                .as_ref()
                .map(|ids| ids.iter().map(|id| Some(id.0)).collect()),
            expires_at: key.expires_at,
            created_at: key.created_at,
            last_used_at: key.last_used_at,
            revoked_at: key.revoked_at,
        }
    }
}

fn owner_ids(owner: KeyOwner) -> (Option<Uuid>, Option<Uuid>) {
    match owner {
        KeyOwner::Personal(user) => (Some(user.0), None),
        KeyOwner::Project(project) => (None, Some(project.0)),
    }
}

impl ApiKeys for PgQueries<'_> {
    fn api_key_by_hash(&mut self, digest: &str) -> Result<Option<ApiKey>> {
        api_keys::table
            .filter(api_keys::token_hash.eq(digest))
            .select(Row::as_select())
            .first(self.connection)
            .optional()
            .context("lookup API key digest")?
            .map(Row::dto)
            .transpose()
    }

    fn api_key(&mut self, id: TokenId) -> Result<Option<ApiKey>> {
        api_keys::table
            .find(id.0)
            .select(Row::as_select())
            .first(self.connection)
            .optional()
            .context("read API key")?
            .map(Row::dto)
            .transpose()
    }

    fn insert_api_key(&mut self, value: &ApiKey) -> Result<()> {
        diesel::insert_into(api_keys::table)
            .values(Row::record(value))
            .execute(self.connection)
            .context("insert API key")?;
        Ok(())
    }

    fn revoke_api_key(&mut self, owner: KeyOwner, id: TokenId, at: DateTime<Utc>) -> Result<bool> {
        let (user, project) = owner_ids(owner);
        let owned = api_keys::table.find(id.0).filter(
            api_keys::user_id
                .eq(user)
                .or(api_keys::project_id.eq(project)),
        );
        let revoked =
            diesel::dsl::sql::<diesel::sql_types::Nullable<diesel::sql_types::Timestamptz>>(
                "COALESCE(revoked_at, ",
            )
            .bind::<diesel::sql_types::Timestamptz, _>(at)
            .sql(")");
        Ok(diesel::update(owned)
            .set(api_keys::revoked_at.eq(revoked))
            .execute(self.connection)
            .context("revoke owned API key")?
            != 0)
    }

    fn touch_api_key(
        &mut self,
        id: TokenId,
        at: DateTime<Utc>,
        before: DateTime<Utc>,
    ) -> Result<()> {
        let target = api_keys::table
            .find(id.0)
            .filter(api_keys::revoked_at.is_null())
            .filter(
                api_keys::last_used_at
                    .is_null()
                    .or(api_keys::last_used_at.lt(before)),
            );
        diesel::update(target)
            .set(api_keys::last_used_at.eq(at))
            .execute(self.connection)
            .context("record API key use")?;
        Ok(())
    }

    fn api_keys(&mut self, owner: KeyOwner) -> Result<Vec<ApiKey>> {
        let (user, project) = owner_ids(owner);
        api_keys::table
            .filter(
                api_keys::user_id
                    .eq(user)
                    .or(api_keys::project_id.eq(project)),
            )
            .order(api_keys::id.asc())
            .select(Row::as_select())
            .load(self.connection)
            .context("list owned API keys")?
            .into_iter()
            .map(Row::dto)
            .collect()
    }
}
