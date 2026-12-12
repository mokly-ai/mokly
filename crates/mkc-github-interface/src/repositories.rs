//! GitHub installation, repository, branch and tree read contracts.

use std::result;

use chrono::{DateTime, Utc};
use serde::de::IgnoredAny;
use serde::{Deserialize, Deserializer};

use crate::error::Result;

/// Type of account that owns an App installation.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
pub enum AccountKind {
    /// A personal GitHub account.
    User,
    /// A GitHub organization.
    Organization,
    /// An enterprise account; callers may reject unsupported installation ownership.
    Enterprise,
    /// GitHub's automated actor, never an installation owner.
    Bot,
}

/// Stable provider account identity.
#[derive(Clone, Debug, Deserialize)]
pub struct Account {
    /// Stable GitHub integer ID.
    pub id: i64,
    /// Current login.
    pub login: String,
    /// Display name, which GitHub gives as null or leaves out when unset.
    #[serde(default)]
    pub name: Option<String>,
    /// Account category.
    #[serde(rename = "type")]
    pub kind: AccountKind,
}

/// Installation state fetched using App authentication.
#[derive(Clone, Debug, Deserialize)]
pub struct Installation {
    /// Stable GitHub installation ID.
    pub id: i64,
    /// Registered App's integer ID.
    pub app_id: i64,
    /// Account administering the installation.
    pub account: Account,
    /// GitHub installation settings URL.
    pub html_url: String,
    /// Suspension timestamp; absent means usable.
    pub suspended_at: Option<DateTime<Utc>>,
}

/// Repository metadata returned by the installed-repositories API.
#[derive(Clone, Debug, Deserialize)]
pub struct Repository {
    /// Stable GitHub repository ID.
    pub id: i64,
    /// Canonical owner/name pair.
    pub full_name: String,
    /// Default branch name, including any embedded slashes.
    pub default_branch: String,
    /// Whether GitHub considers the repository private.
    pub private: bool,
}

/// Latest commit of a branch.
#[derive(Clone, Debug, Deserialize)]
pub struct Branch {
    /// Branch name.
    pub name: String,
    /// Current head commit.
    pub commit: Commit,
}

/// Commit identity at a provider boundary.
#[derive(Clone, Debug, Deserialize)]
pub struct Commit {
    /// Full Git commit object ID.
    pub sha: String,
    /// The Git commit object; absent when GitHub omits it.
    #[serde(default)]
    pub commit: Option<GitCommit>,
}

impl Commit {
    /// Committer date of the commit, or `None` when GitHub gave no readable date.
    pub fn committed_at(&self) -> Option<DateTime<Utc>> {
        self.commit.as_ref()?.committer.as_ref()?.date
    }
}

/// The Git commit object of a commit read.
#[derive(Clone, Debug, Deserialize)]
pub struct GitCommit {
    /// The committer, or `None` when GitHub omits it.
    #[serde(default)]
    pub committer: Option<Signature>,
}

/// A Git signature's date.
#[derive(Clone, Debug, Deserialize)]
pub struct Signature {
    /// RFC 3339 date; a missing or unreadable date is `None`, so a branch read
    /// never fails on it.
    #[serde(default, deserialize_with = "lenient_date")]
    pub date: Option<DateTime<Utc>>,
}

fn lenient_date<'de, D>(deserializer: D) -> result::Result<Option<DateTime<Utc>>, D::Error>
where
    D: Deserializer<'de>,
{
    /// Any JSON value, so that an unexpected type never fails the read.
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Date {
        Text(String),
        Other(IgnoredAny),
    }
    Ok(match Date::deserialize(deserializer)? {
        Date::Text(text) => DateTime::parse_from_rfc3339(&text)
            .ok()
            .map(|date| date.with_timezone(&Utc)),
        Date::Other(_) => None,
    })
}

/// The blob paths of one commit's recursive Git tree.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Tree {
    /// Repository-relative paths of the tree's blob entries, in GitHub's order.
    pub paths: Vec<String>,
    /// GitHub left entries out because the tree passed its recursive read limit.
    pub truncated: bool,
}

/// App and installation reads used by onboarding, webhook reconciliation and
/// config path detection.
#[unimock::unimock(api = RepositoriesMock)]
pub trait Repositories: Send + Sync {
    /// Fetch current installation state with an App JWT.
    fn installation(&self, installation: i64) -> Result<Installation>;
    /// Fetch all repositories currently available to an installation.
    fn repositories(&self, installation: i64) -> Result<Vec<Repository>>;
    /// Fetch a branch by name; a deleted branch is `NotFound`.
    fn branch(&self, installation: i64, repository: &str, branch: &str) -> Result<Branch>;
    /// Fetch the blob paths of a commit's recursive tree. A response past the
    /// client's response size bound is `ResponseTooLarge`.
    fn tree(&self, installation: i64, repository: &str, commit: &str) -> Result<Tree>;
}
