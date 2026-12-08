//! Installed repository, current branch and commit tree reads.

use mkc_github_interface::error::{Error, Result};
use mkc_github_interface::http::{Endpoint, Method, Request};
use mkc_github_interface::repositories::{Branch, Installation, Repositories, Repository, Tree};
use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
use serde::Deserialize;

use crate::client::{GitHub, object_id, repository_path};
use crate::response;

#[derive(Deserialize)]
struct Page {
    repositories: Vec<Repository>,
}

/// A recursive tree answer, reduced to the fields that the read returns.
#[derive(Deserialize)]
struct TreePage {
    tree: Vec<TreeEntry>,
    truncated: bool,
}

#[derive(Deserialize)]
struct TreeEntry {
    path: String,
    #[serde(rename = "type")]
    kind: EntryKind,
}

/// The object type of a tree entry; directories and submodules are not blobs.
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum EntryKind {
    Blob,
    #[serde(other)]
    Other,
}

impl Repositories for GitHub {
    fn installation(&self, installation: i64) -> Result<Installation> {
        if installation <= 0 {
            return Err(Error::InvalidRequest);
        }
        response::decode(self.http.send(&Request {
            method: Method::Get,
            endpoint: Endpoint::Api(format!("/app/installations/{installation}")),
            bearer: Some(self.jwt.issue()?),
            body: None,
        })?)
    }

    fn repositories(&self, installation: i64) -> Result<Vec<Repository>> {
        let mut repositories = Vec::new();
        for page in 1..=1000 {
            let result: Page = response::decode(self.installed(
                installation,
                Method::Get,
                format!("/installation/repositories?per_page=100&page={page}"),
                None,
            )?)?;
            let complete = result.repositories.len() < 100;
            repositories.extend(result.repositories);
            if complete {
                return Ok(repositories);
            }
        }
        Err(Error::InvalidRequest)
    }

    fn branch(&self, installation: i64, repository: &str, branch: &str) -> Result<Branch> {
        if branch.is_empty() {
            return Err(Error::InvalidRequest);
        }
        let root = repository_path(repository)?;
        let name = utf8_percent_encode(branch, NON_ALPHANUMERIC);
        response::decode(self.installed(
            installation,
            Method::Get,
            format!("{root}/branches/{name}"),
            None,
        )?)
    }

    fn tree(&self, installation: i64, repository: &str, commit: &str) -> Result<Tree> {
        if !object_id(commit) {
            return Err(Error::InvalidRequest);
        }
        let root = repository_path(repository)?;
        let page: TreePage = response::decode(self.installed(
            installation,
            Method::Get,
            format!("{root}/git/trees/{commit}?recursive=1"),
            None,
        )?)?;
        Ok(Tree {
            paths: page
                .tree
                .into_iter()
                .filter(|entry| matches!(entry.kind, EntryKind::Blob))
                .map(|entry| entry.path)
                .collect(),
            truncated: page.truncated,
        })
    }
}
