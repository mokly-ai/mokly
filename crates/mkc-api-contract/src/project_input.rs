//! Closed project creation alternatives with an optional installed repository link.

use mkc_domain::slug::ProjectSlug;
use mkc_domain::values::Visibility;
use serde::Deserialize;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::input::deserialize_present;

/// Create one project with either an installed repository or a CLI identity.
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(untagged)]
pub enum CreateProject {
    /// Link a repository from the installation's repository list.
    Installed(InstalledProject),
    /// Publish with the CLI, without a GitHub repository link or cloud builds.
    Repository(RepositoryProject),
}

/// Project inputs backed by an installed repository the App can read.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct InstalledProject {
    pub repository_id: Uuid,
    #[schema(min_length = 1, max_length = 80)]
    pub name: String,
    pub slug: ProjectSlug,
    /// Repository-relative config path ending in .json.
    /// Required by the API, which applies no default.
    pub config_path: String,
    /// Omit visibility to use the workspace plan's default.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub visibility: Option<Visibility>,
}

/// Project inputs backed by the Mokly CLI's portable repository identity.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RepositoryProject {
    /// CLI identity: owner/name on GitHub, or host/owner/name on another Git host.
    #[schema(min_length = 3, max_length = 769)]
    pub repository: String,
    #[schema(min_length = 1, max_length = 80)]
    pub name: String,
    pub slug: ProjectSlug,
    /// Repository-relative config path ending in .json.
    /// Required by the API, which applies no default.
    pub config_path: String,
    /// Omit visibility to use the workspace plan's default.
    #[schema(nullable = false)]
    #[serde(default, deserialize_with = "deserialize_present")]
    pub visibility: Option<Visibility>,
}

#[expect(missing_docs, reason = "each method name says what it returns")]
impl CreateProject {
    pub fn name(&self) -> &str {
        match self {
            Self::Installed(input) => &input.name,
            Self::Repository(input) => &input.name,
        }
    }

    pub fn slug(&self) -> &ProjectSlug {
        match self {
            Self::Installed(input) => &input.slug,
            Self::Repository(input) => &input.slug,
        }
    }

    pub fn config_path(&self) -> &str {
        match self {
            Self::Installed(input) => &input.config_path,
            Self::Repository(input) => &input.config_path,
        }
    }

    /// Return the visibility requested by the caller, if supplied.
    pub fn visibility(&self) -> Option<Visibility> {
        match self {
            Self::Installed(input) => input.visibility,
            Self::Repository(input) => input.visibility,
        }
    }
}
