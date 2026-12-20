//! Strict JSON request models; unknown fields are rejected.

use std::fmt::{self, Debug, Formatter};
use std::result::Result;

use mkc_domain::ids::UserId;
use mkc_domain::slug::{ProjectSlug, WorkspaceSlug};
use mkc_domain::values::{Role, Visibility};
use serde::{Deserialize, Deserializer};
use utoipa::ToSchema;

use crate::openapi::scalars::project_role;
pub(crate) use crate::project_input::CreateProject;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = UpdateAccount)]
pub struct Name {
    #[schema(min_length = 1, max_length = 80)]
    pub name: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateWorkspace {
    #[schema(min_length = 1, max_length = 80)]
    pub name: String,
    pub slug: WorkspaceSlug,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = VersionCommand)]
pub struct Version {
    #[schema(minimum = 1)]
    pub version: i64,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = UpdateWorkspace)]
pub struct Rename {
    #[schema(min_length = 1, max_length = 80)]
    pub name: String,
    pub slug: WorkspaceSlug,
    #[schema(minimum = 1)]
    pub version: i64,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = DeleteProject)]
pub struct Delete {
    pub confirmation_name: String,
    #[schema(minimum = 1)]
    pub version: i64,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = InviteMember)]
pub struct Invite {
    #[schema(format = "email")]
    pub email: String,
    #[schema(schema_with = project_role)]
    pub role: Role,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = UpdateMember)]
pub struct RoleUpdate {
    #[schema(inline)]
    pub role: Role,
    #[schema(minimum = 1)]
    pub version: i64,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UpdateProject {
    /// Optional; absent preserves the stored setting. Enabling requires builds to be available.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub automatic_builds: Option<bool>,
    /// Optional; absent preserves the stored setting. Enabling requires builds to be available.
    /// Pushes to other branches build only while Automatic builds is on.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub branch_builds: Option<bool>,
    pub name: String,
    pub slug: ProjectSlug,
    #[schema(inline)]
    pub visibility: Visibility,
    pub require_approval: bool,
    #[schema(minimum = 1)]
    pub version: i64,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateGrant {
    #[schema(inline, format = Uuid)]
    pub user_id: UserId,
    #[schema(schema_with = project_role)]
    pub role: Role,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = MagicLinkRequest)]
pub struct MagicLink {
    #[schema(format = "email")]
    pub email: String,
    #[schema(nullable = false)]
    pub return_to: Option<String>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = VerifyMagicLink)]
pub struct VerifyLink {
    #[schema(pattern = "^[a-f0-9]{64}$")]
    pub token: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = PreviewSignIn)]
pub struct PreviewCredential {
    /// Preview password, from 1 to 1024 UTF-8 bytes.
    #[schema(format = Password, min_length = 1, max_length = 1024)]
    pub password: String,
    #[schema(nullable = false)]
    pub return_to: Option<String>,
}

impl Debug for PreviewCredential {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("PreviewCredential")
            .finish_non_exhaustive()
    }
}

/// Decode a supplied field as its inner type. Use `serde(default)` for omission.
pub(crate) fn deserialize_present<'de, D, T>(deserializer: D) -> Result<Option<T>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    T::deserialize(deserializer).map(Some)
}
