//! Product responses, separate from provider IDs and credentials.

use std::fmt;

use mkc_domain::ids::{InstallationId, OrganizationId, RepositoryId};
use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Connection {
    #[schema(format = "uri")]
    pub authorize_url: String,
    #[schema(pattern = "^[a-f0-9]{64}$")]
    pub state: String,
    #[schema(pattern = "^[a-f0-9]{64}$")]
    pub code_verifier: String,
}

impl fmt::Debug for Connection {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("GitHubConnection([redacted])")
    }
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Installation {
    #[schema(inline, format = Uuid)]
    pub id: InstallationId,
    #[schema(inline, format = Uuid)]
    pub workspace_id: OrganizationId,
    #[schema(inline)]
    pub account_kind: AccountKind,
    #[schema(inline)]
    pub state: InstallationState,
    pub account: String,
    #[schema(format = "uri")]
    pub manage_url: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Repository {
    #[schema(inline, format = Uuid)]
    pub id: RepositoryId,
    #[schema(inline, format = Uuid)]
    pub installation_id: InstallationId,
    pub full_name: String,
    pub default_branch: String,
    pub private: bool,
}

/// The Mokly configurations on the head commit of a repository's default branch.
#[derive(Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConfigPaths {
    /// Repository-relative config paths, fewest segments first, then in byte order.
    #[schema(max_items = 20)]
    pub paths: Vec<String>,
    /// False when the list may leave out a configuration of the commit.
    pub complete: bool,
}

/// GitHub account category, independent of the product workspace.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum AccountKind {
    User,
    Organization,
}

/// A locally connected installation's current provider availability.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum InstallationState {
    Connected,
    Suspended,
}
