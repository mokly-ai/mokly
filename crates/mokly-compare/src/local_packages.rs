//! Local dependency confinement for base installs.
//!
//! A folder that pins a manager in `packageManager` reads only the lockfiles
//! of that manager. Its other lockfiles, such as a `yarn.lock` that a move to
//! Bun keeps, get no checks and make no Yarn project.
//!
//! Each manifest gets the path rules of every manager that reads it. A Yarn
//! project reads its root manifest, the workspaces that it lists, as
//! `workspace_members` finds them, and each manifest whose nearest lockfile
//! folder is the project root. Yarn Classic rewrites `file:` and `link:`
//! dependency values from their manifest folder, so those use that folder.
//! It resolves every other local value from its lockfile folder, so those use
//! the Classic root. Other managers use the manifest folder. Bun catalogs are
//! specifications of the manifest that declares them, as pnpm catalogs are of
//! their configuration folder.

use std::collections::{BTreeMap, BTreeSet};

use mokly_git::identity::RepoPath;

use crate::ancestor_roots;
use crate::bun_lockfile;
use crate::error::Result;
use crate::local_specifications;
use crate::manager_classic;
use crate::manager_local;
use crate::manager_lockfiles;
use crate::manifest::{self, Manifest};
use crate::npm_lockfiles;
use crate::workspace_members;
use crate::workspace_patterns;

/// The path rules of one manager that reads a manifest.
#[derive(Clone, Copy)]
enum Rules<'a> {
    /// npm, pnpm, Bun, or no manager: every value from the manifest folder.
    Folder,
    /// The Yarn Classic project at this folder.
    Classic(&'a str),
    /// The Yarn Berry project at this folder.
    Berry(&'a str),
}

/// A Yarn project: the dialect of its lockfile and its workspaces.
struct Project<'a> {
    classic: bool,
    members: BTreeSet<&'a str>,
}

pub(crate) fn manifests(files: &BTreeMap<RepoPath, Vec<u8>>) -> Result<BTreeMap<String, Manifest>> {
    files
        .iter()
        .filter(|(path, _)| path.as_str().rsplit('/').next() == Some("package.json"))
        .map(|(path, bytes)| {
            let parent = path
                .as_str()
                .rsplit_once('/')
                .map(|(parent, _)| parent)
                .unwrap_or("")
                .to_owned();
            Ok((parent, manifest::parse(bytes, path.as_str())?))
        })
        .collect()
}

/// Whether Yarn Classic rewrites a dependency value from its manifest folder.
fn rewritten(value: &str) -> bool {
    value.starts_with("file:") || value.starts_with("link:")
}

/// Check the local paths of every manifest, with the rules of each manager
/// that reads it, and of every lockfile that its folder reads.
pub(crate) fn validate(files: &BTreeMap<RepoPath, Vec<u8>>) -> Result<()> {
    let manifests = manifests(files)?;
    let (folders, projects) = projects(files, &manifests);
    for (directory, manifest) in &manifests {
        for rules in readers(directory, &folders, &projects) {
            values(manifest, directory, rules)?;
        }
        for workspace in manifest.workspaces() {
            workspace_patterns::confine(directory, workspace)?;
        }
        for patch in manifest.patches() {
            manifest::target(directory, patch)?;
        }
        for value in manifest.catalogs() {
            local_specifications::validate(value, directory, directory)?;
        }
    }
    for (path, bytes) in files {
        let (folder, name) = split(path.as_str());
        if owner(name).is_some() && !reads(&manifests, folder, name) {
            continue;
        }
        match name {
            "pnpm-workspace.yaml" => manager_local::validate(bytes, path.as_str())?,
            "pnpm-lock.yaml" | "yarn.lock" => manager_lockfiles::validate(bytes, path.as_str())?,
            "package-lock.json" | "npm-shrinkwrap.json" => {
                npm_lockfiles::validate(bytes, path.as_str())?
            }
            "bun.lock" => bun_lockfile::validate(bytes, path.as_str())?,
            _ => {}
        }
    }
    Ok(())
}

/// The folders that hold a lockfile that their manager reads, and the Yarn
/// projects among them.
fn projects<'a>(
    files: &'a BTreeMap<RepoPath, Vec<u8>>,
    manifests: &'a BTreeMap<String, Manifest>,
) -> (BTreeSet<&'a str>, BTreeMap<&'a str, Project<'a>>) {
    let mut folders = BTreeSet::new();
    let mut projects = BTreeMap::new();
    for (path, bytes) in files {
        let (folder, name) = split(path.as_str());
        if !reads(manifests, folder, name) {
            continue;
        }
        folders.insert(folder);
        if name == "yarn.lock" {
            let project = Project {
                classic: manager_classic::lockfile(bytes),
                members: workspace_members::members(folder, manifests),
            };
            projects.insert(folder, project);
        }
    }
    (folders, projects)
}

/// The rules of each manager that reads the manifest in `directory`: of each
/// Yarn project that lists it or whose root is its nearest lockfile folder,
/// or else of its own folder.
fn readers<'a>(
    directory: &str,
    folders: &BTreeSet<&str>,
    projects: &BTreeMap<&'a str, Project<'_>>,
) -> Vec<Rules<'a>> {
    let own = ancestor_roots::directories(directory)
        .into_iter()
        .find(|folder| folders.contains(folder.as_str()));
    let mut readers = projects
        .iter()
        .filter(|(root, project)| {
            own.as_deref() == Some(**root) || project.members.contains(directory)
        })
        .map(|(&root, project)| {
            if project.classic {
                Rules::Classic(root)
            } else {
                Rules::Berry(root)
            }
        })
        .collect::<Vec<_>>();
    if readers.is_empty() {
        readers.push(Rules::Folder);
    }
    readers
}

/// Check the dependency and replacement values of one manifest with the rules
/// of one manager that reads it.
fn values(manifest: &Manifest, directory: &str, rules: Rules<'_>) -> Result<()> {
    let (project, classic, berry) = match rules {
        Rules::Folder => (directory, false, false),
        Rules::Classic(root) => (root, true, false),
        Rules::Berry(root) => (root, false, true),
    };
    let values = manifest
        .packages()
        .map(|(_, value)| (value.as_str(), !classic || rewritten(value)))
        .chain(
            manifest
                .replacements()
                .into_iter()
                .map(|value| (value, !classic)),
        );
    for (value, local) in values {
        let base = if local { directory } else { project };
        if berry {
            local_specifications::validate_berry(value, base, project)?;
        } else {
            local_specifications::validate(value, base, project)?;
        }
    }
    Ok(())
}

/// The folder and the file name of a repository path.
fn split(path: &str) -> (&str, &str) {
    path.rsplit_once('/').unwrap_or(("", path))
}

/// The manager that reads a lockfile, by its file name.
fn owner(name: &str) -> Option<&'static str> {
    match name {
        "npm-shrinkwrap.json" | "package-lock.json" => Some("npm"),
        "pnpm-lock.yaml" => Some("pnpm"),
        "yarn.lock" => Some("yarn"),
        "bun.lock" | "bun.lockb" => Some("bun"),
        _ => None,
    }
}

/// Whether the manager of `folder` reads its lockfile `name`: the folder pins
/// no manager, or it pins the manager of that lockfile.
fn reads(manifests: &BTreeMap<String, Manifest>, folder: &str, name: &str) -> bool {
    owner(name).is_some_and(|owner| {
        manifests
            .get(folder)
            .and_then(Manifest::pinned_manager)
            .is_none_or(|pin| pin == owner)
    })
}

#[cfg(test)]
#[path = "_tests_/bun_confinement_tests.rs"]
mod bun_confinement_tests;

#[cfg(test)]
#[path = "_tests_/pinned_lockfile_tests.rs"]
mod pinned_lockfile_tests;

#[cfg(test)]
#[path = "_tests_/workspace_members_tests.rs"]
mod workspace_members_tests;
