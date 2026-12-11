//! Request and metadata schemas for both API key owners.

use std::fmt;

use chrono::{DateTime, Days, Utc};
use mkc_auth::scopes::Scope;
use mkc_domain::ids::{ProjectId, TokenId, UserId};
use mkc_store_interface::api_key::{ApiKey, KeyOwner};
use serde::{Deserialize, Deserializer, Serialize};
use utoipa::ToSchema;
use utoipa::openapi::schema::{Array, ArrayBuilder, ObjectBuilder, Type};

#[derive(Clone, Copy, Debug, Default, Deserialize, ToSchema)]
pub(crate) enum KeyEnd {
    #[serde(rename = "30-days")]
    ThirtyDays,
    #[default]
    #[serde(rename = "90-days")]
    NinetyDays,
    #[serde(rename = "365-days")]
    Year,
    #[serde(rename = "never")]
    Never,
}

impl KeyEnd {
    pub(crate) fn at(self, created: DateTime<Utc>) -> Option<DateTime<Utc>> {
        let days = match self {
            Self::ThirtyDays => 30,
            Self::NinetyDays => 90,
            Self::Year => 365,
            Self::Never => return None,
        };
        Some(created + Days::new(days))
    }
}

#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CreatePersonalApiKey {
    pub(crate) name: String,
    #[schema(schema_with = personal_scopes)]
    pub(crate) scopes: Vec<Scope>,
    #[serde(default)]
    #[schema(default = "90-days")]
    pub(crate) expires_in: KeyEnd,
    #[schema(nullable = false, inline)]
    #[serde(default, deserialize_with = "project_ids")]
    pub(crate) project_ids: Option<Vec<ProjectId>>,
}

fn project_ids<'de, D: Deserializer<'de>>(input: D) -> Result<Option<Vec<ProjectId>>, D::Error> {
    Vec::deserialize(input).map(Some)
}

#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CreateProjectApiKey {
    pub(crate) name: String,
    #[schema(schema_with = project_scopes)]
    pub(crate) scopes: Vec<Scope>,
    #[serde(default)]
    #[schema(default = "90-days")]
    pub(crate) expires_in: KeyEnd,
}

pub(super) fn scope_list() -> Array {
    scoped_list(|_| true)
}

fn personal_scopes() -> Array {
    scoped_list(Scope::allows_personal_key)
}

fn project_scopes() -> Array {
    scoped_list(Scope::allows_project_key)
}

fn scoped_list(allowed: fn(Scope) -> bool) -> Array {
    ArrayBuilder::new()
        .items(
            ObjectBuilder::new()
                .schema_type(Type::String)
                .enum_values(Some(
                    Scope::ALL
                        .iter()
                        .copied()
                        .filter(|scope| allowed(*scope))
                        .map(Scope::as_str),
                )),
        )
        .build()
}

#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[schema(as = ApiKeyOwner)]
pub(crate) enum ApiKeyOwnerView {
    Personal {
        #[serde(rename = "userId")]
        #[schema(inline, format = Uuid)]
        user_id: UserId,
    },
    Project {
        #[serde(rename = "projectId")]
        #[schema(inline, format = Uuid)]
        project_id: ProjectId,
    },
}

#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = ApiKey)]
pub(crate) struct ApiKeyView {
    /// Opaque API key identifier.
    #[schema(value_type = String, format = Uuid)]
    pub(crate) id: TokenId,
    pub(crate) owner: ApiKeyOwnerView,
    pub(crate) name: String,
    pub(crate) prefix: String,
    #[schema(schema_with = scope_list)]
    pub(crate) scopes: Vec<Scope>,
    #[schema(required, inline)]
    pub(crate) project_ids: Option<Vec<ProjectId>>,
    #[schema(required)]
    pub(crate) expires_at: Option<DateTime<Utc>>,
    pub(crate) created_at: DateTime<Utc>,
    #[schema(required)]
    pub(crate) last_used_at: Option<DateTime<Utc>>,
    #[schema(required)]
    pub(crate) revoked_at: Option<DateTime<Utc>>,
}

impl From<ApiKey> for ApiKeyView {
    fn from(key: ApiKey) -> Self {
        Self {
            id: key.id,
            owner: match key.owner {
                KeyOwner::Personal(user_id) => ApiKeyOwnerView::Personal { user_id },
                KeyOwner::Project(project_id) => ApiKeyOwnerView::Project { project_id },
            },
            name: key.name,
            prefix: key.prefix,
            scopes: key.scopes.iter().collect(),
            project_ids: key.project_ids,
            expires_at: key.expires_at,
            created_at: key.created_at,
            last_used_at: key.last_used_at,
            revoked_at: key.revoked_at,
        }
    }
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ApiKeyCreated {
    pub(crate) key: ApiKeyView,
    #[schema(pattern = "^mkc_[0-9a-f]{64}$")]
    pub(crate) secret: String,
}

impl fmt::Debug for ApiKeyCreated {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("ApiKeyCreated(<redacted>)")
    }
}
