//! Request and metadata schemas for both API key owners.

use std::fmt;

use chrono::{DateTime, Days, Utc};
use mkc_domain::ids::{ProjectId, TokenId, UserId};
use mkc_domain::scopes::Scope;
use serde::{Deserialize, Deserializer, Serialize};
use utoipa::ToSchema;
use utoipa::openapi::schema::{Array, ArrayBuilder, ObjectBuilder, Type};

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Default, Deserialize, ToSchema)]
pub enum KeyEnd {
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

#[expect(missing_docs, reason = "each method name says what it returns")]
impl KeyEnd {
    pub fn at(self, created: DateTime<Utc>) -> Option<DateTime<Utc>> {
        let days = match self {
            Self::ThirtyDays => 30,
            Self::NinetyDays => 90,
            Self::Year => 365,
            Self::Never => return None,
        };
        Some(created + Days::new(days))
    }
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreatePersonalApiKey {
    pub name: String,
    #[schema(schema_with = personal_scopes)]
    pub scopes: Vec<Scope>,
    #[serde(default)]
    #[schema(default = "90-days")]
    pub expires_in: KeyEnd,
    #[schema(nullable = false, inline)]
    #[serde(default, deserialize_with = "project_ids")]
    pub project_ids: Option<Vec<ProjectId>>,
}

fn project_ids<'de, D: Deserializer<'de>>(input: D) -> Result<Option<Vec<ProjectId>>, D::Error> {
    Vec::deserialize(input).map(Some)
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateProjectApiKey {
    pub name: String,
    #[schema(schema_with = project_scopes)]
    pub scopes: Vec<Scope>,
    #[serde(default)]
    #[schema(default = "90-days")]
    pub expires_in: KeyEnd,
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

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[schema(as = ApiKeyOwner)]
pub enum ApiKeyOwnerView {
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

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = ApiKey)]
pub struct ApiKeyView {
    /// Opaque API key identifier.
    #[schema(value_type = String, format = Uuid)]
    pub id: TokenId,
    pub owner: ApiKeyOwnerView,
    pub name: String,
    pub prefix: String,
    #[schema(schema_with = scope_list)]
    pub scopes: Vec<Scope>,
    #[schema(required, inline)]
    pub project_ids: Option<Vec<ProjectId>>,
    #[schema(required)]
    pub expires_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    #[schema(required)]
    pub last_used_at: Option<DateTime<Utc>>,
    #[schema(required)]
    pub revoked_at: Option<DateTime<Utc>>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApiKeyCreated {
    pub key: ApiKeyView,
    #[schema(pattern = "^mkc_[0-9a-f]{64}$")]
    pub secret: String,
}

impl fmt::Debug for ApiKeyCreated {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("ApiKeyCreated(<redacted>)")
    }
}
