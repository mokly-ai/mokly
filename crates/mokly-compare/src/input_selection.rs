//! The files that count as the dependency inputs of one side.
//!
//! Every manifest and lockfile counts. A pnpm or Yarn lockfile makes every
//! `pnpm-workspace.yaml`, `.yarnrc.yml`, `.yarnrc`, and `.npmrc` an input.
//! Bun reads its project `bunfig.toml` and `.npmrc` from the root that it
//! selects, and a Bun install runs only in a Bun root that Bun selects as
//! itself, so a Bun lockfile makes the two files beside it inputs. Bun opens
//! them by name, and a file system that ignores letter case opens a path
//! that differs only in ASCII case, so those paths count too.
//! Paths below `node_modules` select nothing.

use std::collections::BTreeSet;

use crate::inputs::is_lock;

/// The input rule of one side, found from all of its candidate paths.
pub(crate) struct Selection {
    /// Whether a pnpm or Yarn lockfile exists.
    manager_config: bool,
    /// The folders that hold a Bun lockfile, in ASCII lower case.
    bun_folders: BTreeSet<String>,
}

impl Selection {
    /// Find the rule of one side from all of its candidate paths.
    pub(crate) fn new<'a>(paths: impl IntoIterator<Item = &'a str>) -> Self {
        let mut selection = Self {
            manager_config: false,
            bun_folders: BTreeSet::new(),
        };
        for path in paths {
            if path.split('/').any(|part| part == "node_modules") {
                continue;
            }
            let (folder, name) = split(path);
            match name {
                "pnpm-lock.yaml" | "yarn.lock" => selection.manager_config = true,
                "bun.lock" | "bun.lockb" => {
                    selection.bun_folders.insert(folder.to_ascii_lowercase());
                }
                _ => {}
            }
        }
        selection
    }

    /// Whether `path` is a dependency input of this side.
    pub(crate) fn selected(&self, path: &str) -> bool {
        let (folder, name) = split(path);
        is_lock(path)
            || name == "package.json"
            || self.manager_config
                && matches!(
                    name,
                    "pnpm-workspace.yaml" | ".yarnrc.yml" | ".yarnrc" | ".npmrc"
                )
            || bun_project_file(name) && self.bun_folders.contains(&folder.to_ascii_lowercase())
    }
}

/// Whether `name` opens as Bun's `bunfig.toml` or `.npmrc` on a file system
/// that ignores ASCII letter case.
fn bun_project_file(name: &str) -> bool {
    name.eq_ignore_ascii_case("bunfig.toml") || name.eq_ignore_ascii_case(".npmrc")
}

/// The folder and the file name of a repository path.
fn split(path: &str) -> (&str, &str) {
    path.rsplit_once('/').unwrap_or(("", path))
}
