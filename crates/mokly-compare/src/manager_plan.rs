//! Locked install roots selected from configuration and package ancestors.
//!
//! An explicit `packageManager` pin chooses the manager of a lockfile folder
//! before the lockfile order does. So the checks of one manager, such as the
//! Yarn Berry linker and plugin checks, run only when that manager is the
//! choice, and a project that keeps another manager's lockfile during a
//! migration installs with its pinned manager.

use std::collections::BTreeMap;

use crate::ancestor_roots;
use crate::error::{Error, Result};
use crate::inputs::Inputs;
use crate::local_packages;
use crate::manager::{Manager, RepositoryPath, Root, version_major};
use crate::manager_bun;
use crate::manager_classic::{self, Configuration};
use crate::manager_yaml;
use crate::manager_yarnrc;
use crate::manifest::Manifest;

/// The lockfiles that make a folder an install root candidate.
const LOCKFILES: [&str; 6] = [
    "npm-shrinkwrap.json",
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "bun.lock",
    "bun.lockb",
];

/// The manager of one lockfile folder and the exact version that its pin
/// requests.
struct Choice {
    manager: Manager,
    requested: Option<String>,
}

pub(crate) fn roots(inputs: &Inputs, configured: &[String]) -> Result<Vec<Root>> {
    let manifests = local_packages::manifests(&inputs.files)?;
    let mut roots = Vec::new();
    for directory in directories(configured) {
        let Some(Choice { manager, requested }) = choice(inputs, &manifests, &directory)? else {
            continue;
        };
        if manager == Manager::Bun
            && let Some(config) = file(inputs, &directory, "bunfig.toml")
        {
            manager_bun::validate(config, &path(&directory, "bunfig.toml"))?;
        }
        let berry_cache = if manager == Manager::YarnBerry {
            berry_config(inputs, &directory)?.1
        } else {
            None
        };
        roots.push(Root {
            classic: if manager == Manager::YarnClassic {
                Some(Configuration::read(inputs, &directory)?)
            } else {
                None
            },
            berry_cache,
            directory,
            manager,
            requested,
            version: String::new(),
        });
    }
    if roots.is_empty() {
        return Err(Error::UnsupportedManager);
    }
    Ok(roots)
}

pub(crate) fn directories(configured: &[String]) -> Vec<String> {
    let mut candidates = vec![String::new()];
    for configured in configured {
        for directory in ancestor_roots::directories(configured) {
            if !candidates.contains(&directory) {
                candidates.push(directory);
            }
        }
    }
    candidates
}

/// The manager that the folder `directory` selects, or none when the folder
/// holds no lockfile. A `packageManager` pin chooses first. Only an unpinned
/// folder uses the lockfile order, and only a Yarn choice reads the Yarn
/// lockfile dialect and configuration.
fn choice(
    inputs: &Inputs,
    manifests: &BTreeMap<String, Manifest>,
    directory: &str,
) -> Result<Option<Choice>> {
    let has = |name: &str| file(inputs, directory, name).is_some();
    if !LOCKFILES.iter().any(|name| has(name)) {
        return Ok(None);
    }
    let Some(manifest) = manifests.get(directory) else {
        return Err(Error::UnsupportedManager);
    };
    let Some(pin) = manifest.package_manager.as_deref() else {
        let manager = inferred(inputs, directory)?;
        if manager == Manager::Bun && !has("bun.lock") {
            return Err(Error::UnsupportedManager);
        }
        return Ok(Some(Choice {
            manager,
            requested: None,
        }));
    };
    let choice = pinned(pin)?;
    let locked = match choice.manager {
        Manager::Npm => has("npm-shrinkwrap.json") || has("package-lock.json"),
        Manager::Pnpm => has("pnpm-lock.yaml"),
        Manager::YarnClassic | Manager::YarnBerry => {
            if yarn(inputs, directory)? != choice.manager {
                return Err(Error::UnsupportedVersion);
            }
            true
        }
        Manager::Bun => has("bun.lock"),
    };
    if !locked {
        return Err(Error::UnsupportedManager);
    }
    Ok(Some(choice))
}

/// The manager of an unpinned lockfile folder, in the order npm, pnpm, Yarn,
/// then Bun.
fn inferred(inputs: &Inputs, directory: &str) -> Result<Manager> {
    let has = |name: &str| file(inputs, directory, name).is_some();
    if has("npm-shrinkwrap.json") || has("package-lock.json") {
        Ok(Manager::Npm)
    } else if has("pnpm-lock.yaml") {
        Ok(Manager::Pnpm)
    } else if has("yarn.lock") {
        yarn(inputs, directory)
    } else {
        Ok(Manager::Bun)
    }
}

/// The manager of a `packageManager` pin, and the version that it requests
/// from a manager that enforces its own pin.
fn pinned(pin: &str) -> Result<Choice> {
    let Some((name, version)) = pin.split_once('@') else {
        return Err(Error::UnsupportedVersion);
    };
    let version = version.split('+').next().unwrap_or("");
    let manager = match name {
        "npm" => Manager::Npm,
        "pnpm" => Manager::Pnpm,
        "yarn" => match version_major(version) {
            Some(1) => Manager::YarnClassic,
            Some(4) => Manager::YarnBerry,
            _ => return Err(Error::UnsupportedVersion),
        },
        "bun" => Manager::Bun,
        _ => return Err(Error::UnsupportedManager),
    };
    if !manager.pinned() {
        return Ok(Choice {
            manager,
            requested: None,
        });
    }
    if !manager.supports(version) {
        return Err(Error::UnsupportedVersion);
    }
    Ok(Choice {
        manager,
        requested: Some(version.to_owned()),
    })
}

fn yarn(inputs: &Inputs, root: &str) -> Result<Manager> {
    let Some(lock) = file(inputs, root, "yarn.lock") else {
        return Err(Error::UnsupportedManager);
    };
    if manager_classic::lockfile(lock) {
        return Ok(Manager::YarnClassic);
    }
    if !manager_yaml::fields(lock, &path(root, "yarn.lock"))?.contains_key("__metadata") {
        return Err(Error::UnsupportedManager);
    }
    match berry_linker(inputs, root)?.as_deref() {
        Some("node-modules") => {}
        None | Some("pnp") => return Err(Error::YarnPnp),
        _ => return Err(Error::UnsupportedManager),
    }
    Ok(Manager::YarnBerry)
}

fn berry_linker(inputs: &Inputs, root: &str) -> Result<Option<String>> {
    Ok(berry_config(inputs, root)?.0)
}

fn berry_config(inputs: &Inputs, root: &str) -> Result<(Option<String>, Option<RepositoryPath>)> {
    let mut linker = None;
    let mut cache = None;
    for directory in ancestor_roots::directories(root) {
        let Some(bytes) = file(inputs, &directory, ".yarnrc.yml") else {
            continue;
        };
        let path = path(&directory, ".yarnrc.yml");
        let config = manager_yaml::fields(bytes, &path)?;
        if config.contains_key("plugins")
            || config.contains_key("networkSettings")
            || config
                .get("defaultProtocol")
                .is_some_and(|value| value.as_deref() != Some("npm:"))
        {
            return Err(Error::InvalidInput { path });
        }
        manager_yarnrc::validate(bytes, &path, &directory, root)?;
        if linker.is_none()
            && let Some(value) = config.get("nodeLinker")
        {
            linker = Some(
                value
                    .clone()
                    .ok_or(Error::InvalidInput { path: path.clone() })?,
            );
        }
        if cache.is_none()
            && let Some(value) = config.get("cacheFolder")
        {
            cache = Some(RepositoryPath::confine(
                &directory,
                value.as_deref().ok_or(Error::InvalidInput { path })?,
            )?);
        }
    }
    Ok((linker, cache))
}

/// The checked bytes of the input `name` in the folder `root`.
pub(crate) fn file<'a>(inputs: &'a Inputs, root: &str, name: &str) -> Option<&'a [u8]> {
    let path = path(root, name);
    inputs
        .files
        .iter()
        .find(|(candidate, _)| candidate.as_str() == path)
        .map(|(_, bytes)| bytes.as_slice())
}

/// The repository path of `name` in the folder `root`.
pub(crate) fn path(root: &str, name: &str) -> String {
    if root.is_empty() {
        name.to_owned()
    } else {
        format!("{root}/{name}")
    }
}

#[cfg(test)]
#[path = "_tests_/manager_plan_tests.rs"]
mod manager_plan_tests;

#[cfg(test)]
#[path = "_tests_/bun_plan_tests.rs"]
mod bun_plan_tests;
